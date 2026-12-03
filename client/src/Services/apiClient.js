// 백엔드 API 공통 요청 도구 (5단계 서버 연동)
// - 모든 요청은 같은 출처의 /api/v1 로 보내고, 개발 서버(Vite)가 백엔드(기본 http://localhost:4000)로 전달합니다.
// - 로그인 세션은 httpOnly 쿠키로만 유지합니다. 토큰·비밀번호를 브라우저 저장소에 저장하지 않습니다.
// - 서버 오류 형식 { error: { code, message, fieldErrors } } 를 ApiError 로 바꿉니다.

// 실행 모드: 기본은 실제 서버. client/.env.local 에 VITE_API_MODE=mock 을 넣으면 기존 개발용 Mock 화면으로 동작합니다.
export const API_MODE = import.meta.env.VITE_API_MODE === 'mock' ? 'mock' : 'server';
export const MOCK_MODE = import.meta.env.DEV && API_MODE === 'mock';
export const SERVER_MODE = !MOCK_MODE;
export const API_BASE = '/api/v1';

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'NETWORK_ERROR', errorCode = '', fieldErrors = {} } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.errorCode = errorCode || code;
    this.fieldErrors = fieldErrors;
  }
}

// 서버가 돌려준 상대 주소(/api/v1/images/…)를 화면에서 쓸 주소로 (현재는 같은 출처라 그대로)
export const assetUrl = path => (typeof path === 'string' && path ? path : null);

// 데이터 변경 신호: 등록·변경·취소(GET 이 아닌 요청)가 성공하면 숫자가 올라가고,
// useQuery 와 회원·운영자·관리자 데이터 저장소가 이 신호를 보고 화면 데이터를 다시 불러옵니다. (5-3)
// 저장소는 함께 전달되는 { method, path } 로 "이 변경이 내 목록에 영향을 주는지" 판단해 필요한 목록만 다시 불러옵니다.
let revision = 0;
const revisionListeners = new Set();
export const dataRevision = {
  subscribe(listener) { revisionListeners.add(listener); return () => revisionListeners.delete(listener); },
  get: () => revision,
  bump(change = {}) { revision += 1; revisionListeners.forEach(listener => listener(change)); },
};

// 변경 주소(path)가 규칙 목록의 어느 것에 해당하는지 → 다시 불러올 목록 이름들
//   rules: [[정규식, ['목록', ...]], ...]  / 해당 규칙이 없으면 fallback (기본: 모두)
export function affectedLists(path, rules, fallback) {
  const match = rules.find(([pattern]) => pattern.test(path || ''));
  return match ? match[1] : fallback;
}

export async function apiRequest(method, path, { body, rawBody, headers: extraHeaders, signal, query, silent = false } = {}) {
  const search = query ? `?${new URLSearchParams(Object.entries(query).filter(([, value]) => value !== undefined && value !== null && value !== ''))}` : '';
  let response;
  try {
    response = await fetch(`${API_BASE}${path}${search === '?' ? '' : search}`, {
      method,
      credentials: 'include',
      signal,
      headers: { Accept: 'application/json', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...extraHeaders },
      body: rawBody !== undefined ? rawBody : body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new ApiError('서버에 연결할 수 없습니다. 백엔드 서버가 켜져 있는지 확인해 주세요.');
  }
  const text = await response.text();
  let data;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!response.ok) {
    const error = data?.error;
    const resolvedCode = error?.errorCode || error?.code || data?.errorCode || 'HTTP_ERROR';
    throw new ApiError(error?.message || `요청을 처리하지 못했습니다. (${response.status})`, {
      status: response.status,
      code: resolvedCode,
      errorCode: resolvedCode,
      fieldErrors: error?.fieldErrors || {},
    });
  }
  if (method !== 'GET' && !silent) dataRevision.bump({ method, path });
  return data;
}

// 상세 조회에서 404 는 "찾을 수 없음"(null) 으로 처리 (useQuery 가 null 을 '없는 항목'으로 표시)
export function notFoundToNull(error) {
  if (error?.status === 404) return null;
  throw error;
}

// 서버 검증 오류는 "입력값을 확인해 주세요." 와 항목별 문구(fieldErrors)로 옵니다. 화면 한 줄 안내에는 첫 항목 문구를 함께 보여 줍니다.
export function errorText(error, fallback = '요청을 처리하지 못했습니다.') {
  const first = error?.fieldErrors ? Object.values(error.fieldErrors).find(value => typeof value === 'string' && value) : '';
  return first && first !== error.message ? `${error.message} ${first}` : error?.message || fallback;
}

export const api = {
  get: (path, options) => apiRequest('GET', path, options),
  post: (path, body, options) => apiRequest('POST', path, { ...options, body: body ?? {} }),
  put: (path, body, options) => apiRequest('PUT', path, { ...options, body: body ?? {} }),
  patch: (path, body, options) => apiRequest('PATCH', path, { ...options, body: body ?? {} }),
  delete: (path, options) => apiRequest('DELETE', path, options),
};
