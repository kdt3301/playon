import { errors, HttpError } from '../errors.js';
import { findSession, touchSession, SESSION_COOKIE } from './sessions.js';

// 모든 요청: httpOnly 세션 쿠키로 DB 세션을 조회해 req.user 를 채웁니다 (없으면 null).
// 원클릭 게스트도 고유 임시 회원(user.is_guest = TRUE) + auth_session 으로 동일하게 인증합니다.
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
      next();
    } catch (error) {
      next(error);
    }
  };
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// 게스트 체험 계정에게 허용되는 쓰기 경로 (본인 임시 데이터만 생성·해제되며 로그아웃/1시간 만료 시 자동 삭제)
const GUEST_ALLOWED_WRITE_PATHS = [
  /^\/auth(?:\/.*)?$/,
  /^\/ai(?:\/.*)?$/,
  /^\/me\/registered-centers(?:\/[^/]+)?$/,
  /^\/center-applications(?:\/.*)?$/,
  /^\/images(?:\/[^/]+)?$/,
  /^\/programs\/[^/]+\/(?:applications|consultations)$/,
  /^\/program-applications\/[^/]+\/cancel$/,
  /^\/facilities\/[^/]+\/reservations$/,
  /^\/facility-reservations\/[^/]+(?:\/cancel)?$/,
  /^\/consultations\/[^/]+\/(?:cancel|confirm)$/,
];

// 게스트 민감 기능 차단 미들웨어:
// - 센터 등록(/me/registered-centers), 내 센터 등록 신청(/center-applications), AI 분석, 본인 임시 예약·이미지 업로드는 허용
// - 관리자 심사·운영 조치(/admin/*), 회원정보 변경(PATCH /me), 공지·문의·승인요청·공용 센터 정보 수정 등은 403 차단 유지
export function guardGuestWrites(req, res, next) {
  if (!req.user?.isGuest || SAFE_METHODS.has(req.method)) return next();
  const p = req.path || '';
  if (GUEST_ALLOWED_WRITE_PATHS.some(re => re.test(p))) return next();
  return next(
    new HttpError(
      403,
      'GUEST_RESTRICTED',
      '게스트 체험 모드에서는 사용할 수 없는 기능입니다. 일반 회원으로 로그인해 이용해 주세요.',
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
