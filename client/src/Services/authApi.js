import { api } from './apiClient.js';
// 회원가입·로그인 API (서버: server/docs/01-auth-session.md)

// GET /api/v1/auth/username-availability?username= → { available } (하위 호환용 유지)
export async function checkUsernameAvailability(username) {
  const data = await api.get('/auth/username-availability', { query: { username } });
  return Boolean(data?.available);
}

// POST /api/v1/auth/signup → 201 { user } (username 없이 가입, 이메일 인증 완료 시각 저장)
export async function signup(values) {
  const { name, email, emailVerified = true, password, phone, birthDate, terms, privacy } = values;
  return api.post('/auth/signup', {
    name,
    displayName: name,
    email,
    emailVerified: Boolean(emailVerified),
    password,
    phone,
    birthDate,
    terms,
    privacy,
  });
}

// POST /api/v1/auth/login → { user } + 세션 쿠키
export async function login({ email, password }) {
  return api.post('/auth/login', { email, password });
}

// POST /api/v1/auth/guest-login → { user: { ..., isGuest: true } } + 서명된 게스트 쿠키
export async function guestLogin() {
  return api.post('/auth/guest-login', {});
}
