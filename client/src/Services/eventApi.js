import { MOCK_MODE, api } from './apiClient.js';
import { noticeStore } from './noticeApi.js';

// 할인/혜택 화면 = 공지 유형이 "이벤트·할인 혜택(EVENT)"인 공지 (사용자 결정, 2026-11-20)
// 서버 모드: GET /api/v1/notices?category=EVENT · Mock 모드: 개발용 공지 저장소에서 같은 유형만
const toEvent = notice => ({ id: notice.id, name: notice.title, description: notice.content, createdAt: notice.createdAt });
export const getEvents = async ({ signal } = {}) => (MOCK_MODE
  ? noticeStore.getSnapshot().filter(notice => notice.category === 'EVENT')
  : (await api.get('/notices', { signal, query: { category: 'EVENT', size: 100 } })).items
).map(toEvent);
