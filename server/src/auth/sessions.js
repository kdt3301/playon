import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { cleanupGuestUser } from '../services/guestCleanupService.js';

// 서버 세션 저장소 (auth_session 테이블)
// - 브라우저 쿠키에는 무작위 토큰 원본, DB에는 SHA-256 해시만 저장합니다.
// - expires_at은 마지막 요청 + 유휴 시간이며, 요청이 올 때마다 연장합니다.
export const SESSION_COOKIE = 'playon_sid';
export const GUEST_COOKIE = 'playon_guest'; // 구형 서명 게스트 쿠키 정리용 호환 상수
const TOUCH_INTERVAL_SECONDS = 60; // 매 요청마다 UPDATE하지 않도록 1분 단위로만 연장

export const hashToken = token => createHash('sha256').update(token).digest('hex');

// CLIENT_URL이 https://로 시작할 때만 쿠키에 Secure 플래그를 부여합니다.
// EC2 HTTP IP 배포(http://15.165.63.140) 및 로컬(http://localhost:5173)에서는 secure: false로 동작합니다.
export function isSecureCookie(configOrBool) {
  if (typeof configOrBool === 'boolean') return configOrBool;
  if (configOrBool && typeof configOrBool === 'object') {
    if (typeof configOrBool.cookieSecure === 'boolean') return configOrBool.cookieSecure;
    if (typeof configOrBool.clientUrl === 'string') return configOrBool.clientUrl.trim().toLowerCase().startsWith('https://');
  }
  return false;
}

export async function createSession(db, { userId, userAgent, idleMinutes }) {
  const token = randomBytes(32).toString('base64url');
  await db.execute(
    `INSERT INTO auth_session (id, user_id, token_hash, user_agent, created_at, last_used_at, expires_at)
     VALUES (?, ?, ?, ?, NOW(3), NOW(3), NOW(3) + INTERVAL ? MINUTE)`,
    [randomUUID(), userId, hashToken(token), (userAgent || '').slice(0, 255) || null, idleMinutes],
  );
  return token;
}

// 유효한 세션과 회원을 함께 조회합니다. 만료·폐기·탈퇴 회원은 null.
export async function findSession(db, token) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
  const [rows] = await db.execute(
    `SELECT s.id AS session_id,
            TIMESTAMPDIFF(SECOND, s.last_used_at, NOW(3)) AS idle_seconds,
            u.id, u.username, u.display_name, u.email, u.email_verified_at, u.phone, u.birth_date,
            u.role, u.is_guest, u.account_status, u.joined_at, u.version
       FROM auth_session s
       JOIN \`user\` u ON u.id = s.user_id
      WHERE s.token_hash = ?
        AND s.revoked_at IS NULL
        AND s.expires_at > NOW(3)
        AND u.deleted_at IS NULL`,
    [hashToken(token)],
  );
  const row = rows[0];
  if (!row) return null;
  return { ...row, isGuest: Boolean(row.is_guest) };
}

export async function touchSession(db, row, idleMinutes) {
  if (row.idle_seconds < TOUCH_INTERVAL_SECONDS) return;
  await db.execute(
    `UPDATE auth_session
        SET last_used_at = NOW(3), expires_at = NOW(3) + INTERVAL ? MINUTE
      WHERE id = ? AND revoked_at IS NULL`,
    [idleMinutes, row.session_id],
  );
}

export async function revokeSession(db, token) {
  await db.execute(
    'UPDATE auth_session SET revoked_at = NOW(3) WHERE token_hash = ? AND revoked_at IS NULL',
    [hashToken(token)],
  );
}

// 로그인 성공 공통 처리: 기존 세션 폐기(세션 고정 방지) → 새 세션 → 쿠키 발급 → 마지막 로그인 시각 기록
export async function startLoginSession({ db, req, res, config, userId }) {
  if (req.user?.isGuest && req.user.id !== userId) {
    await cleanupGuestUser(db, req.user.id);
  } else if (req.sessionToken) {
    await revokeSession(db, req.sessionToken);
  }
  const token = await createSession(db, { userId, userAgent: req.get('user-agent'), idleMinutes: config.sessionIdleMinutes });
  await db.execute('UPDATE `user` SET last_login_at = NOW(3) WHERE id = ?', [userId]);
  res.cookie(SESSION_COOKIE, token, sessionCookieOptions(config));
}

export function sessionCookieOptions(configOrBool) {
  // maxAge/expires를 지정하지 않아 브라우저를 닫으면 사라지는 세션 쿠키입니다.
  return { httpOnly: true, sameSite: 'lax', secure: isSecureCookie(configOrBool), path: '/' };
}

// 원클릭 게스트 체험 로그인: 매 요청마다 고유한 임시 게스트 계정을 DB에 생성해 세션을 발급합니다.
// 여러 사용자가 동시에 체험해도 서로의 등록 센터·신청 데이터가 섞이지 않으며,
// 로그아웃 시 즉시 삭제, 미로그아웃 이탈 시 1시간 후 스케줄러가 자동 삭제합니다.
export async function startGuestSession({ db, req, res, config }) {
  if (req.user?.isGuest) {
    await cleanupGuestUser(db, req.user.id);
  } else if (req.sessionToken) {
    await revokeSession(db, req.sessionToken);
  }
  if (req.cookies?.[GUEST_COOKIE] || req.signedCookies?.[GUEST_COOKIE]) {
    clearGuestCookie(res, config);
  }

  const suffix = randomUUID();
  const userId = `guest-${suffix}`;
  const email = `guest-${suffix}@guest.playon.local`;

  await db.execute(
    `INSERT INTO \`user\` (id, username, display_name, email, role, is_guest, account_status, password_hash, joined_at, last_login_at)
     VALUES (?, NULL, '게스트 체험', ?, 'USER', TRUE, 'ACTIVE', NULL, NOW(3), NOW(3))`,
    [userId, email],
  );

  const token = await createSession(db, {
    userId,
    userAgent: req.get('user-agent'),
    idleMinutes: Math.min(Number(config.sessionIdleMinutes || 120), 60),
  });
  res.cookie(SESSION_COOKIE, token, sessionCookieOptions(config));

  const [rows] = await db.execute('SELECT * FROM `user` WHERE id = ?', [userId]);
  const user = rows[0];
  return { ...user, isGuest: true };
}

export function clearGuestCookie(res, configOrBool) {
  res.clearCookie(GUEST_COOKIE, { ...sessionCookieOptions(configOrBool), signed: true });
}
