import { notConnected } from './apiConnection.js';
// TODO: 서버의 인증 세션을 확인하고 화면용 { displayName, role }로 변환합니다.
// 서버 응답 규격이 아니며, 인증되지 않았을 때만 null로 변환합니다.
// 운영 인증은 URL/브라우저 저장소로 결정하지 않습니다. DEV 선택 역할은 별도 Mock 경계에서만 복원합니다.
export const getSession = notConnected;
// TODO: 서버 세션/쿠키를 폐기하는 실제 로그아웃 요청을 연결합니다.
export const logoutSession = notConnected;
