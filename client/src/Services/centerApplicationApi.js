import { createServerCenterStore } from './serverCenters.js';
import { MOCK_MODE, api } from './apiClient.js';
import { saveWithUploads } from './imageUploadApi.js';
import { governanceStore } from './governanceState.js';
import { mockCenters } from '../Data/MockCenters.js';
import { createCenterApplicationStore } from './centerApplicationStoreCore.js';
import { sessionStore } from './sessionStore.js';
import { notConnected } from './apiConnection.js';
import { isAdminSession } from '../Utils/roles.js';
import { createMockStorage } from './mockStorage.js';
import { withCenterMapAssets } from './centerMapAssets.js';
let storage=null;
if(MOCK_MODE){try{storage=globalThis.localStorage;}catch{/* 저장소 차단 시 메모리로 동작 */}}

export const centerReviewEnabled = MOCK_MODE && import.meta.env.VITE_ENABLE_CENTER_REVIEW_TOOLS === 'true';
export const centerApplicationStore = !MOCK_MODE ? createServerCenterStore() : createCenterApplicationStore({
  seedCenters:mockCenters.map(withCenterMapAssets),centerPolicy:governanceStore.centerPolicy, enabled:MOCK_MODE, allowReview:MOCK_MODE,
  persistence:MOCK_MODE&&storage?createMockStorage(storage,'playon.dev.centerApplications.v1'):null,
  createImage:file => URL.createObjectURL(file), releaseImage:url => URL.revokeObjectURL(url),
});
function mockUser() {
  const session = sessionStore.getSnapshot();
  if (!MOCK_MODE || session.source !== 'mock') return null;
  return session.user;
}
// 서버 모드: 지도 검색으로 확인된 공식 주소와 좌표로 POST /center-applications 제출 (이미지 첨부 선택·미첨부 시 NULL 저장)
async function submitServerApplication({ values, image = null, coordinates, staticMapImage = null }) {
  const address = values.address.trim();
  const verified = coordinates?.address === address && Number.isFinite(coordinates.latitude) && Number.isFinite(coordinates.longitude) && !(coordinates.latitude === 0 && coordinates.longitude === 0);
  if (!address || !verified) throw new Error('지도 검색으로 실제 위치를 선택해 주세요.');
  if (!image && !staticMapImage) {
    return api.post('/center-applications', {
      ...values,
      address,
      latitude: coordinates.latitude,
      longitude: coordinates.longitude,
      imageId: null,
      staticMapImageId: null,
    });
  }
  const uploads = [
    ...(image ? [{ file: image, alt: `${values.name.trim()} 대표 이미지` }] : []),
    ...(staticMapImage ? [{ file: staticMapImage, alt: `${values.name.trim()} 지도 이미지` }] : []),
  ];
  return saveWithUploads(uploads, ids => {
    const imageId = image ? ids[0] : null;
    const staticMapImageId = staticMapImage ? ids[image ? 1 : 0] : null;
    return api.post('/center-applications', {
      ...values,
      address,
      latitude: coordinates.latitude,
      longitude: coordinates.longitude,
      imageId,
      staticMapImageId,
    });
  });
}
export async function submitCenterApplication(payload) {
  if(!MOCK_MODE)return submitServerApplication(payload);
  const user=mockUser(); if(!user) return notConnected();
  return centerApplicationStore.submit({ ...payload,user });
}
export async function updateCenterInfo(centerId, body) {
  if (MOCK_MODE) return notConnected();
  return api.patch(`/centers/${encodeURIComponent(centerId)}`, body);
}
export async function getMyCenterApplications() {
  if(!MOCK_MODE)return (await api.get('/me/center-applications')).items;
  const user=mockUser(); if(!user) return notConnected();
  return centerApplicationStore.getMy(user);
}
export const getApprovedCenters = () => centerApplicationStore.getApproved();
export const getCenterById = id => centerApplicationStore.getById(id);
// 개발 전용 도구만 호출합니다. 실제 관리자 권한을 흉내 내거나 회원 역할을 변경하지 않습니다.
export function requireMockAdmin() {
  const state=sessionStore.getSnapshot();
  if(!MOCK_MODE || state.source!=='mock' || !isAdminSession(state))throw new Error('개발용 관리자 로그인에서만 사용할 수 있습니다. 실제 서버 권한 검증은 별도입니다.');
  return state.user;
}
// 서버 모드 (5-5): POST /admin/center-applications/:id/reviews { status, reason } (승인하면 센터 생성 + 신청자 운영자 권한)
export const reviewCenterApplication = (id,status,reason='') => {
  if(!MOCK_MODE)return api.post(`/admin/center-applications/${encodeURIComponent(id)}/reviews`,{status,...(reason?{reason}:{})});
  const reviewer=requireMockAdmin();
  const row=centerApplicationStore.getSnapshot().applications.find(item=>item.id===id);
  if(!row || !['PENDING','HELD'].includes(row.approvalStatus) || !['APPROVED','REJECTED','HELD'].includes(status))throw new Error('승인 대기 신청만 심사할 수 있습니다. 목록을 다시 확인해 주세요.');
  return centerApplicationStore.review(id,status,reason,reviewer);
};
export const setCenterOperatingStatus=(id,status,reason='')=>{if(!['APPROVED','SUSPENDED'].includes(status))throw new Error('센터 운영 상태를 확인해 주세요.');return governanceStore.centerAction(requireMockAdmin(),id,status==='SUSPENDED',reason);};
export const resetCenterApplications = () => {requireMockAdmin();centerApplicationStore.reset();};

const unwatchGovernance=governanceStore.subscribe(()=>centerApplicationStore.refreshPolicy());
if(import.meta.hot)import.meta.hot.dispose(unwatchGovernance);
