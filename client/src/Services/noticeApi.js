import { api, notFoundToNull } from './apiClient.js';
import { MOCK_MODE } from './apiClient.js';
import { createNoticeStore } from './noticeStoreCore.js';
import { createMockStorage } from './mockStorage.js';
import { requireMockAdmin } from './centerApplicationApi.js';
import { saveWithUploads } from './imageUploadApi.js';
let storage=null;
if(MOCK_MODE){try{storage=globalThis.localStorage;}catch{/* 메모리로 계속 동작 */}}
export const noticeStore=createNoticeStore({enabled:MOCK_MODE,authorize:requireMockAdmin,persistence:MOCK_MODE?createMockStorage(storage,'playon.dev.notices.v1'):null,createImage:file=>URL.createObjectURL(file),releaseImage:url=>URL.revokeObjectURL(url)});
// 서버 모드: GET /api/v1/notices (고정 먼저 → 최신순), /notices/:id (열 때마다 조회수 +1, 없으면 null)
export const getNotices = async ({signal}={}) => MOCK_MODE?noticeStore.getSnapshot():(await api.get('/notices',{signal,query:{size:100}})).items;
export const getNotice = async ({id,signal}) => MOCK_MODE?noticeStore.get(id):api.get(`/notices/${encodeURIComponent(id)}`,{signal}).catch(notFoundToNull);
// TODO: 모든 변경 요청의 관리자 권한은 서버에서 검증해야 합니다. UI 숨김은 보안이 아닙니다.
// 서버 모드 (5-5): 작성 POST /notices · 수정 PATCH /notices/:id · 삭제 DELETE /notices/:id (관리자만, 서버가 작성자·작성일 결정)
//   첨부 이미지: 새로 고른 파일은 먼저 POST /images 로 올리고, 기존 이미지는 id 그대로 → images: [{ id, alt }] (순서 = 표시 순서, 최대 5장)
//   저장이 실패하면 이번에 올린 이미지는 지웁니다 (saveWithUploads).
function saveNotice({category,title,content,pinned,version,images=[]},send){
  const fresh=images.filter(image=>image.file);
  return saveWithUploads(fresh.map(image=>({file:image.file,alt:image.alt||image.name})),ids=>{
    let next=0;
    return send({category,title,content,pinned,...(version===undefined?{}:{version}),images:images.map(image=>image.file?{id:ids[next++],alt:image.alt||image.name||''}:{id:image.id,alt:image.alt||''})});
  });
}
export const createNotice = async payload => MOCK_MODE?noticeStore.create(payload):saveNotice(payload,body=>api.post('/notices',body));
export const updateNotice = async payload => MOCK_MODE?noticeStore.update(payload):saveNotice(payload,body=>api.patch(`/notices/${encodeURIComponent(payload.id)}`,body));
export const deleteNotice = async ({id}) => MOCK_MODE?noticeStore.remove(id):api.delete(`/notices/${encodeURIComponent(id)}`);
