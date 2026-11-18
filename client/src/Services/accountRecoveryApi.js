import { notConnected } from './apiConnection.js';
// TODO: 백엔드와 요청/응답·메일 링크·인증 방식을 합의한 후 연결합니다. URL을 임의로 정하지 않습니다.
// 입력값, 비밀번호, 토큰을 로그·스토리지에 기록하지 마십시오.
export const requestPasswordResetEmail = notConnected;
// 화면용 검증 결과: valid / invalid / expired. 실제 서버 DTO는 별도 협의 후 어댑터에서 변환합니다.
export const validatePasswordResetToken = notConnected;
export const resetPassword = notConnected;
// OAuth/OIDC 방식·redirect URI·state/nonce/PKCE·서버 세션 처리는 아직 결정하지 않았습니다.
// 현재는 공급자 SDK를 로드하거나 리다이렉트/토큰 발급/계정 생성을 하지 않습니다.
export const startSocialLogin = notConnected;
