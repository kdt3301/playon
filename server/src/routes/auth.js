import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { withTransaction } from '../db.js';
import { errors, HttpError } from '../errors.js';
import { hashPassword, verifyAgainstDummy, verifyPassword } from '../auth/password.js';
import {
  clearGuestCookie,
  GUEST_COOKIE,
  revokeSession,
  SESSION_COOKIE,
  sessionCookieOptions,
  startGuestSession,
  startLoginSession,
} from '../auth/sessions.js';
import { toUserDto } from '../auth/userDto.js';
import { validateLogin, validateSignup, validUsername } from '../auth/validation.js';
import { cleanupGuestUser } from '../services/guestCleanupService.js';

const LOGIN_FAILED = '이메일 또는 비밀번호가 올바르지 않습니다.';

export function limiter({ windowMinutes, limit }) {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res, next) => next(new HttpError(429, 'RATE_LIMITED', '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.')),
  });
}

// 회원 테이블 UNIQUE 위반을 입력 칸별 오류로 바꿉니다.
function duplicateFieldErrors(error) {
  if (error?.code !== 'ER_DUP_ENTRY') return null;
  if (error.sqlMessage?.includes('uq_user_email')) return { email: '이미 가입된 이메일입니다.' };
  if (error.sqlMessage?.includes('uq_user_username')) return { username: '이미 사용 중인 아이디입니다.' };
  return null;
}

export function authRouter({ db, config, rateLimits = {} }) {
  const router = Router();
  // 시연 시 같은 Wi-Fi에서 다수 동시 접속해도 429가 발생하지 않도록 허용 횟수를 넉넉히 설정
  const loginLimit = limiter(rateLimits.login || { windowMinutes: 15, limit: 200 });
  const publicLimit = limiter(rateLimits.public || { windowMinutes: 15, limit: 300 });

  // API-07 아이디 중복 확인
  router.get('/username-availability', publicLimit, async (req, res) => {
    const username = typeof req.query.username === 'string' ? req.query.username.trim() : '';
    if (!validUsername(username)) throw errors.validation({ username: '영문으로 시작하는 4~20자의 영문, 숫자, 밑줄을 입력해 주세요.' });
    const [rows] = await db.execute('SELECT 1 FROM `user` WHERE username = ? LIMIT 1', [username]);
    res.json({ available: rows.length === 0 });
  });

  // API-06 회원가입: 회원 + 약관 동의 2건을 한 트랜잭션으로 저장. 가입 후 자동 로그인하지 않습니다.
  //   username은 선택(NULL 허용), 이메일 인증 완료 시각(email_verified_at)을 현재 시각으로 저장합니다.
  router.post('/signup', publicLimit, async (req, res) => {
    const { values, errors: fieldErrors } = validateSignup(req.body);
    if (Object.keys(fieldErrors).length) throw errors.validation(fieldErrors);

    const taken = {};
    if (values.username !== null) {
      const [existing] = await db.execute(
        'SELECT LOWER(TRIM(email)) = ? AS email_taken, username = ? AS username_taken FROM `user` WHERE LOWER(TRIM(email)) = ? OR username = ?',
        [values.email, values.username, values.email, values.username],
      );
      if (existing.some(row => row.email_taken)) taken.email = '이미 가입된 이메일입니다.';
      if (existing.some(row => row.username_taken)) taken.username = '이미 사용 중인 아이디입니다.';
    } else {
      const [existing] = await db.execute(
        'SELECT 1 FROM `user` WHERE LOWER(TRIM(email)) = ? LIMIT 1',
        [values.email],
      );
      if (existing.length) taken.email = '이미 가입된 이메일입니다.';
    }
    if (Object.keys(taken).length) throw new HttpError(409, 'CONFLICT', '이미 사용 중인 정보가 있습니다.', taken);

    const userId = randomUUID();
    const passwordHash = await hashPassword(values.password);
    try {
      await withTransaction(db, async connection => {
        // role은 요청 값과 무관하게 항상 USER (관리자는 DB에서 직접 지정)
        await connection.execute(
          `INSERT INTO \`user\` (id, username, display_name, email, email_verified_at, phone, birth_date, role, password_hash)
           VALUES (?, ?, ?, ?, NOW(3), ?, ?, 'USER', ?)`,
          [userId, values.username, values.name, values.email, values.phone, values.birthDate, passwordHash],
        );
        await connection.execute(
          `INSERT INTO user_consent (user_id, consent_type, consent_version)
           VALUES (?, 'TERMS', ?), (?, 'PRIVACY', ?)`,
          [userId, config.termsVersion, userId, config.termsVersion],
        );
      });
    } catch (error) {
      const duplicate = duplicateFieldErrors(error); // 동시에 같은 값으로 가입한 경우
      if (duplicate) throw new HttpError(409, 'CONFLICT', '이미 사용 중인 정보가 있습니다.', duplicate);
      throw error;
    }
    const [rows] = await db.execute('SELECT * FROM `user` WHERE id = ?', [userId]);
    res.status(201).json({ user: toUserDto(rows[0]) });
  });

  // API-01 로그인: 성공하면 세션 쿠키 발급
  router.post('/login', loginLimit, async (req, res) => {
    const { values, errors: fieldErrors } = validateLogin(req.body);
    if (Object.keys(fieldErrors).length) throw errors.validation(fieldErrors);

    const [rows] = await db.execute(
      'SELECT * FROM `user` WHERE LOWER(TRIM(email)) = ? AND deleted_at IS NULL AND is_guest = FALSE',
      [values.email],
    );
    const user = rows[0];
    const ok = user?.password_hash
      ? await verifyPassword(values.password, user.password_hash)
      : await verifyAgainstDummy(values.password); // 가입 여부를 응답 시간으로 드러내지 않음
    if (!ok) throw new HttpError(401, 'INVALID_CREDENTIALS', LOGIN_FAILED);
    if (user.account_status === 'RESTRICTED') throw new HttpError(403, 'ACCOUNT_RESTRICTED', '이용이 제한된 계정입니다.');

    if (req.cookies?.[GUEST_COOKIE] || req.signedCookies?.[GUEST_COOKIE]) {
      clearGuestCookie(res, config);
    }
    await startLoginSession({ db, req, res, config, userId: user.id });
    res.json({ user: toUserDto(user) });
  });

  // 원클릭 게스트 체험 로그인: 요청마다 고유 임시 게스트 계정을 생성해 세션 쿠키 발급 (isGuest: true)
  router.post('/guest-login', publicLimit, async (req, res) => {
    const guestUser = await startGuestSession({ db, req, res, config });
    res.json({ user: toUserDto(guestUser) });
  });

  // API-02 로그아웃: 세션이 없어도 성공. 임시 게스트라면 연관 데이터와 계정을 즉시 삭제합니다.
  router.post('/logout', async (req, res) => {
    let cleanedGuest = false;
    if (req.user?.isGuest) {
      const result = await cleanupGuestUser(db, req.user.id);
      cleanedGuest = Boolean(result.deleted);
    } else if (req.sessionToken) {
      await revokeSession(db, req.sessionToken);
    }
    res.clearCookie(SESSION_COOKIE, sessionCookieOptions(config));
    if (req.cookies?.[GUEST_COOKIE] || req.signedCookies?.[GUEST_COOKIE]) {
      clearGuestCookie(res, config);
    }
    res.json({ success: true, cleanedGuest });
  });

  // API-03 현재 사용자: 비로그인이면 { user: null } (프론트 세션 어댑터 규칙)
  router.get('/me', (req, res) => {
    res.json({ user: toUserDto(req.user) });
  });

  return router;
}
