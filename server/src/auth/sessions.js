import { createHash, randomBytes, randomUUID } from 'node:crypto';

// 서버 세션 저장소 (auth_session 테이블)
// - 브라우저 쿠키에는 무작위 토큰 원본, DB에는 SHA-256 해시만 저장합니다.
// - expires_at은 마지막 요청 + 유휴 시간이며, 요청이 올 때마다 연장합니다.
export const SESSION_COOKIE = 'playon_sid';
export const GUEST_COOKIE = 'playon_guest';
export const GUEST_USER_ID = 'guest-preview';
const TOUCH_INTERVAL_SECONDS = 60; // 매 요청마다 UPDATE하지 않도록 1분 단위로만 연장

export const hashToken = token => createHash('sha256').update(token).digest('hex');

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
            u.role, u.account_status, u.joined_at, u.version
       FROM auth_session s
       JOIN \`user\` u ON u.id = s.user_id
      WHERE s.token_hash = ?
        AND s.revoked_at IS NULL
        AND s.expires_at > NOW(3)
        AND u.deleted_at IS NULL`,
    [hashToken(token)],
  );
  return rows[0] || null;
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
  if (req.sessionToken) await revokeSession(db, req.sessionToken);
  const token = await createSession(db, { userId, userAgent: req.get('user-agent'), idleMinutes: config.sessionIdleMinutes });
  await db.execute('UPDATE `user` SET last_login_at = NOW(3) WHERE id = ?', [userId]);
  res.cookie(SESSION_COOKIE, token, sessionCookieOptions(config.isProduction));
}

export function sessionCookieOptions(isProduction) {
  // maxAge/expires를 지정하지 않아 브라우저를 닫으면 사라지는 세션 쿠키입니다.
  return { httpOnly: true, sameSite: 'lax', secure: isProduction, path: '/' };
}

export function createGuestUserRow() {
  return {
    id: GUEST_USER_ID,
    username: null,
    display_name: '게스트 체험',
    email: 'guest@playon.preview',
    email_verified_at: null,
    phone: null,
    birth_date: null,
    role: 'USER',
    account_status: 'ACTIVE',
    joined_at: new Date(),
    version: 1,
    isGuest: true,
  };
}

// 원클릭 게스트 체험 세션: DB에 회원/세션 행을 생성하지 않고 서명된 httpOnly 쿠키로만 발급합니다.
export async function startGuestSession({ db, req, res, config }) {
  if (req.sessionToken) {
    await revokeSession(db, req.sessionToken);
    res.clearCookie(SESSION_COOKIE, sessionCookieOptions(config.isProduction));
  }
  const idleMinutes = Number(config.sessionIdleMinutes || 120);
  const payload = JSON.stringify({ g: 1, exp: Date.now() + idleMinutes * 60_000 });
  res.cookie(GUEST_COOKIE, payload, { ...sessionCookieOptions(config.isProduction), signed: true });
  return createGuestUserRow();
}

export function readGuestSession(req) {
  const raw = req.signedCookies?.[GUEST_COOKIE];
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.g === 1 && Number.isFinite(parsed?.exp) && parsed.exp > Date.now()) {
      return createGuestUserRow();
    }
  } catch {
    return null;
  }
  return null;
}

export function clearGuestCookie(res, isProduction) {
  res.clearCookie(GUEST_COOKIE, { ...sessionCookieOptions(isProduction), signed: true });
}
