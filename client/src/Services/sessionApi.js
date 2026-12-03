import { api } from './apiClient.js';
// 서버의 로그인 세션(쿠키)을 확인해 화면용 사용자로 변환합니다. 비로그인이면 null.
// 서버 응답: GET /api/v1/auth/me → { user: { id, username, displayName, email, phone, birthDate, role, joinedAt, accountStatus } | null }
export async function getSession() {
  const data = await api.get('/auth/me');
  return data?.user ? { ...data.user } : null;
}
// 서버 세션을 폐기합니다. (POST /api/v1/auth/logout, 이미 로그아웃 상태여도 성공)
export async function logoutSession() {
  await api.post('/auth/logout');
}
