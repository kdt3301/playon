import { randomBytes, randomUUID } from 'node:crypto';
import { Router } from 'express';
import { withTransaction } from '../db.js';
import { errors, HttpError } from '../errors.js';
import { hashPassword } from '../auth/password.js';
import { hashToken, SESSION_COOKIE, sessionCookieOptions } from '../auth/sessions.js';
import { EMAIL_PATTERN, normalizeEmail, passwordError } from '../auth/validation.js';
import { limiter } from './auth.js';

// 비밀번호 찾기·재설정 (password_reset_token 테이블)
//   POST /auth/password-reset/request  { email }            → 항상 202 (가입 여부를 드러내지 않음)
//   POST /auth/password-reset/verify   { token }            → { status: valid | invalid | expired }
//   POST /auth/password-reset/confirm  { token, password }  → 비밀번호 변경 + 링크 사용 처리 + 모든 세션 로그아웃
// 사용자 결정: 링크 30분 · 한 번만 사용 · 새로 요청하면 이전 링크 무효 · 소셜 전용 계정(비밀번호 없음)에는 보내지 않음 · 변경 후 모든 기기 로그아웃
// 토큰 원문은 메일 링크에만 들어가고 DB 에는 SHA-256 해시만 저장합니다. 토큰을 주소 경로에 넣지 않으려고 verify 도 POST 로 받습니다.

const NOTICE = '입력한 이메일이 가입되어 있다면 재설정 안내 메일이 발송됩니다.';
const INVALID = '유효하지 않은 재설정 링크입니다. 새 재설정 링크를 요청해 주세요.';
const EXPIRED = '재설정 링크가 만료되었습니다. 새 재설정 링크를 요청해 주세요.';

// 링크 상태: 토큰이 없거나 이미 썼거나, 그 사이 계정이 이용 제한·탈퇴·소셜 전용이 되었으면 invalid
// (확인 화면과 실제 변경이 같은 판정을 쓰도록 계정 상태까지 함께 봄)
const statusOf = row => (!row || row.used_at || !row.account_ok ? 'invalid' : row.expired ? 'expired' : 'valid');

async function findToken(connection, token, { lock = false } = {}) {
  if (typeof token !== 'string' || !token || token.length > 200) return null;
  const [[row]] = await connection.query(
    `SELECT t.id, t.user_id, t.used_at, (t.expires_at <= NOW(3)) AS expired,
            (u.account_status = 'ACTIVE' AND u.deleted_at IS NULL AND u.password_hash IS NOT NULL) AS account_ok
       FROM password_reset_token t JOIN \`user\` u ON u.id = t.user_id
      WHERE t.token_hash = ? ${lock ? 'FOR UPDATE' : ''}`,
    [hashToken(token)],
  );
  return row ? { ...row, expired: Boolean(row.expired), account_ok: Boolean(row.account_ok) } : null;
}

export function passwordResetRouter({ db, config, mailer, rateLimits = {} }) {
  const router = Router();
  // 시연 Wi-Fi 동시 접속 대응: 15분당 허용 횟수를 넉넉히 설정
  const requestLimit = limiter(rateLimits.passwordReset || { windowMinutes: 15, limit: 50 });
  const publicLimit = limiter(rateLimits.public || { windowMinutes: 15, limit: 200 });
  const minutes = config.passwordResetMinutes || 30;
  const linkFor = token => `${config.clientUrl}/#/reset-password?token=${encodeURIComponent(token)}`;

  router.post('/request', requestLimit, async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    if (!EMAIL_PATTERN.test(email) || email.length > 254) throw errors.validation({ email: '올바른 이메일 주소를 입력해 주세요.' });

    // 정상 계정 + 비밀번호가 있는 계정에만 발송. 그 밖의 경우도 응답은 똑같이 202
    const [[user]] = await db.query(
      "SELECT id, email, display_name, password_hash FROM `user` WHERE email = ? AND deleted_at IS NULL AND account_status = 'ACTIVE' AND is_guest = FALSE",
      [email],
    );
    let mail = null;
    if (user?.password_hash) {
      const token = randomBytes(32).toString('base64url');
      await withTransaction(db, async connection => {
        // 새로 요청하면 아직 쓰지 않은 이전 링크는 모두 무효 (used_at 기록)
        await connection.query('UPDATE password_reset_token SET used_at = NOW(3) WHERE user_id = ? AND used_at IS NULL', [user.id]);
        await connection.query(
          'INSERT INTO password_reset_token (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, NOW(3) + INTERVAL ? MINUTE)',
          [randomUUID(), user.id, hashToken(token), minutes],
        );
      });
      mail = { to: user.email, name: user.display_name, link: linkFor(token), minutes };
    }
    // 응답을 먼저 보내고 메일은 뒤에서 발송 → 가입 여부에 따라 응답 시간이 달라지지 않고, 메일 서버가 느려도 화면이 기다리지 않음
    res.status(202).json({ accepted: true, message: NOTICE });
    if (mail) {
      Promise.resolve()
        .then(() => mailer.sendPasswordReset(mail))
        // 발송 실패도 화면에는 같은 안내 (가입 여부 노출 방지). 서버 로그로만 확인
        .catch(error => console.error('[비밀번호 재설정] 메일 발송 실패:', error.message));
    }
  });

  router.post('/verify', publicLimit, async (req, res) => {
    res.json({ status: statusOf(await findToken(db, req.body?.token)) });
  });

  router.post('/confirm', publicLimit, async (req, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    // 회원가입과 같은 규칙 (auth/validation.js validateSignup)
    if (passwordError(password)) throw errors.validation({ password: passwordError(password) });
    const passwordHash = await hashPassword(password);

    await withTransaction(db, async connection => {
      // 같은 링크로 동시에 두 번 바꾸지 못하도록 토큰 행을 잠금
      const row = await findToken(connection, req.body?.token, { lock: true });
      const status = statusOf(row);
      if (status === 'expired') throw new HttpError(400, 'TOKEN_EXPIRED', EXPIRED);
      if (status !== 'valid') throw new HttpError(400, 'TOKEN_INVALID', INVALID);
      // 계정 행도 잠가서, 변경 도중 이용 제한과 엇갈리지 않게 다시 확인
      const [[user]] = await connection.query('SELECT id, account_status, password_hash FROM `user` WHERE id = ? AND deleted_at IS NULL FOR UPDATE', [row.user_id]);
      if (!user || user.account_status !== 'ACTIVE' || !user.password_hash) throw new HttpError(400, 'TOKEN_INVALID', INVALID);
      await connection.query('UPDATE `user` SET password_hash = ?, version = version + 1 WHERE id = ?', [passwordHash, user.id]);
      await connection.query('UPDATE password_reset_token SET used_at = NOW(3) WHERE user_id = ? AND used_at IS NULL', [user.id]);
      // 모든 기기 로그아웃 (사용자 결정)
      await connection.query('UPDATE auth_session SET revoked_at = NOW(3) WHERE user_id = ? AND revoked_at IS NULL', [user.id]);
    });
    res.clearCookie(SESSION_COOKIE, sessionCookieOptions(config));
    res.json({ reset: true });
  });

  return router;
}
