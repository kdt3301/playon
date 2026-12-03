import { errors, HttpError } from '../errors.js';
import { findSession, readGuestSession, touchSession, SESSION_COOKIE } from './sessions.js';

export const GUEST_CENTER_PREVIEW_RESPONSE = Object.freeze({
  previewOnly: true,
  isGuestPreview: true,
  message: '게스트 체험 모드에서는 센터 정보가 실제 저장되지 않습니다.',
});

// 모든 요청: 일반 세션 쿠키 → 서명된 게스트 체험 쿠키 순으로 확인해 req.user 를 채웁니다 (없으면 null).
export function loadSession({ db, idleMinutes }) {
  return async (req, res, next) => {
    req.user = null;
    req.sessionToken = req.cookies?.[SESSION_COOKIE] || null;
    try {
      if (req.sessionToken) {
        const row = await findSession(db, req.sessionToken);
        if (row) {
          req.user = row;
          await touchSession(db, row, idleMinutes);
          return next();
        }
      }
      const guest = readGuestSession(req);
      if (guest) req.user = guest;
      next();
    } catch (error) {
      next(error);
    }
  };
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const CENTER_MUTATION_PATHS = [
  /^\/center-applications(?:\/.*)?$/,
  /^\/centers(?:\/.*)?$/,
  /^\/approval-requests(?:\/.*)?$/,
];

// 게스트 체험 모드 DB 쓰기 원천 차단 미들웨어:
// - 인증(/auth/*)과 읽기 전용 AI 분석(/ai/*)은 허용
// - 센터 등록·수정·삭제 계열은 DB에 쓰지 않고 200 previewOnly 응답 반환
// - 그 외 모든 DB 변경 요청은 403으로 차단해 DB 오염 방지
export function guardGuestWrites(req, res, next) {
  if (!req.user?.isGuest || SAFE_METHODS.has(req.method)) return next();
  const p = req.path || '';
  if (p.startsWith('/auth/') || p.startsWith('/ai/')) return next();
  if (CENTER_MUTATION_PATHS.some(re => re.test(p))) {
    return res.status(200).json(GUEST_CENTER_PREVIEW_RESPONSE);
  }
  return next(
    new HttpError(
      403,
      'GUEST_PREVIEW_ONLY',
      '게스트 체험 모드에서는 데이터를 저장할 수 없습니다. 일반 회원으로 로그인해 이용해 주세요.',
    ),
  );
}

// 로그인 필수. 이용 제한 회원은 조회(/auth/me)만 가능하고 나머지 기능은 막습니다.
export function requireAuth(req, res, next) {
  if (!req.user) return next(errors.unauthenticated());
  if (req.user.account_status === 'RESTRICTED') return next(new HttpError(403, 'ACCOUNT_RESTRICTED', '이용이 제한된 계정입니다.'));
  next();
}

export const requireRole = (...roles) => (req, res, next) => {
  requireAuth(req, res, error => {
    if (error) return next(error);
    if (!roles.includes(req.user.role)) return next(errors.forbidden());
    next();
  });
};

// 쿠키 인증 CSRF 보호: 상태를 바꾸는 요청은 등록된 프론트 주소에서 온 경우만 허용합니다.
// (SameSite=Lax 쿠키 + Origin 검사의 이중 방어. Origin이 없는 서버 간 호출·curl은 허용)
export function checkOrigin(clientOrigins) {
  const safe = new Set(['GET', 'HEAD', 'OPTIONS']);
  return (req, res, next) => {
    const origin = req.headers.origin;
    if (safe.has(req.method) || !origin || clientOrigins.includes(origin)) return next();
    next(new HttpError(403, 'FORBIDDEN_ORIGIN', '허용되지 않은 출처의 요청입니다.'));
  };
}
