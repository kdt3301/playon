import { MOCK_MODE, api } from './apiClient.js';
import { notConnected } from './apiConnection.js';

// 고객센터 문의 (server/docs/07-support.md)
//   회원·운영자: 작성 POST /inquiries · 내 목록 GET /me/inquiries · 수정 PATCH /inquiries/:id · 삭제 DELETE /inquiries/:id (답변 전까지만)
//   관리자: 목록 GET /admin/inquiries · 답변 POST /admin/inquiries/:id/answer
// Mock 모드에는 문의 저장소가 없어 "연결 준비 중"으로 표시합니다.
const path = id => `/inquiries/${encodeURIComponent(id)}`;
const body = ({ category, title, content }) => ({ category, title, content });
export const getMyInquiries = async ({ signal } = {}) => (MOCK_MODE ? notConnected() : (await api.get('/me/inquiries', { signal })).items);
export const createInquiry = values => (MOCK_MODE ? notConnected() : api.post('/inquiries', body(values)));
export const updateInquiry = ({ id, ...values }) => (MOCK_MODE ? notConnected() : api.patch(path(id), body(values)));
export const deleteInquiry = id => (MOCK_MODE ? notConnected() : api.delete(path(id)));
export const getAdminInquiries = async ({ signal, id: filters = {} } = {}) => (MOCK_MODE ? notConnected() : (await api.get('/admin/inquiries', { signal, query: { size: 100, ...filters } })).items);
export const answerInquiry = ({ id, answer }) => (MOCK_MODE ? notConnected() : api.post(`/admin${path(id)}/answer`, { answer }));
