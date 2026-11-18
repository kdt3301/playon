import { notConnected } from './apiConnection.js';
import { createNoticeStore } from './noticeStoreCore.js';
import { createMockStorage } from './mockStorage.js';
import { requireMockAdmin } from './centerApplicationApi.js';
let storage=null;
if(import.meta.env.DEV){try{storage=globalThis.localStorage;}catch{/* 메모리로 계속 동작 */}}
export const noticeStore=createNoticeStore({enabled:import.meta.env.DEV,authorize:requireMockAdmin,persistence:import.meta.env.DEV?createMockStorage(storage,'playon.dev.notices.v1'):null,createImage:file=>URL.createObjectURL(file),releaseImage:url=>URL.revokeObjectURL(url)});
export const getNotices = async () => import.meta.env.DEV?noticeStore.getSnapshot():notConnected();
export const getNotice = async ({id}) => import.meta.env.DEV?noticeStore.get(id):notConnected();
// TODO: 모든 변경 요청의 관리자 권한은 서버에서 검증해야 합니다. UI 숨김은 보안이 아닙니다.
export const createNotice = async payload => import.meta.env.DEV?noticeStore.create(payload):notConnected();
export const updateNotice = async payload => import.meta.env.DEV?noticeStore.update(payload):notConnected();
export const deleteNotice = async ({id}) => import.meta.env.DEV?noticeStore.remove(id):notConnected();
