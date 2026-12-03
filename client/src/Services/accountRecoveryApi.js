import { notConnected } from './apiConnection.js';
import { MOCK_MODE, api } from './apiClient.js';
import { sessionStore } from './sessionStore.js';
// 비밀번호 찾기·재설정 (server/docs/06-password-reset.md)
//   메일 요청 POST /auth/password-reset/request { email } → 항상 202 (가입 여부를 드러내지 않음)
//   링크 확인 POST /auth/password-reset/verify { token } → { status: valid | invalid | expired }
//   변경     POST /auth/password-reset/confirm { token, password } → 변경 후 모든 기기 로그아웃
// 메일 링크 형식: {CLIENT_URL}/#/reset-password?token=… (30분, 한 번만 사용)
// 입력값, 비밀번호, 토큰을 로그·스토리지에 기록하지 마십시오. Mock 모드는 기존처럼 미리보기만 합니다.
const quiet = { silent: true }; // 화면 데이터와 무관하므로 새로고침 신호를 보내지 않음
export const requestPasswordResetEmail = ({ email }) => MOCK_MODE ? notConnected() : api.post('/auth/password-reset/request', { email }, quiet);
export const validatePasswordResetToken = async ({ token }) => MOCK_MODE ? notConnected() : (await api.post('/auth/password-reset/verify', { token }, quiet)).status;
export const resetPassword = async ({ token, password }) => {
  if (MOCK_MODE) return notConnected();
  const result = await api.post('/auth/password-reset/confirm', { token, password }, quiet);
  await sessionStore.refresh?.(); // 이 브라우저도 로그아웃 상태로 갱신
  return result;
};
// OAuth/OIDC 방식·redirect URI·state/nonce/PKCE·서버 세션 처리는 아직 결정하지 않았습니다.
// 현재는 공급자 SDK를 로드하거나 리다이렉트/토큰 발급/계정 생성을 하지 않습니다.
// 소셜 로그인: 서버가 OAuth(state·PKCE)와 세션을 처리합니다. 브라우저는 서버 시작 주소로 이동만 합니다.
// 성공하면 서버가 #/main 으로, 실패하면 #/login?socialError=코드 로 돌려보냅니다. (server/docs/02-social-login.md)
export async function startSocialLogin({ provider }) {
  if (!['kakao', 'google'].includes(provider)) throw new Error('지원하지 않는 로그인 방식입니다.');
  window.location.assign(`/api/v1/auth/social/${provider}/start`);
}
