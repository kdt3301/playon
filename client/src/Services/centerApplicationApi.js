import { governanceStore } from './governanceState.js';
import { mockCenters } from '../Data/MockCenters.js';
import { createCenterApplicationStore } from './centerApplicationStoreCore.js';
import { sessionStore } from './sessionStore.js';
import { notConnected } from './apiConnection.js';
import { isAdminSession } from '../Utils/roles.js';
import { createMockStorage } from './mockStorage.js';
import { withCenterMapAssets } from './centerMapAssets.js';
let storage=null;
if(import.meta.env.DEV){try{storage=globalThis.localStorage;}catch{/* 저장소 차단 시 메모리로 동작 */}}

export const centerReviewEnabled = import.meta.env.DEV && import.meta.env.VITE_ENABLE_CENTER_REVIEW_TOOLS === 'true';
export const centerApplicationStore = createCenterApplicationStore({
  seedCenters:mockCenters.map(withCenterMapAssets),centerPolicy:governanceStore.centerPolicy, enabled:import.meta.env.DEV, allowReview:import.meta.env.DEV,
  persistence:import.meta.env.DEV&&storage?createMockStorage(storage,'playon.dev.centerApplications.v1'):null,
  createImage:file => URL.createObjectURL(file), releaseImage:url => URL.revokeObjectURL(url),
});
function mockUser() {
  const session = sessionStore.getSnapshot();
  if (!import.meta.env.DEV || session.source !== 'mock') return null;
  return session.user;
}
// TODO: 백엔드 협의 후 아래 함수를 실제 인증/인가 및 저장·조회 어댑터로 교체합니다.
export async function submitCenterApplication(payload) {
  const user=mockUser(); if(!user) return notConnected();
  return centerApplicationStore.submit({ ...payload,user });
}
export async function getMyCenterApplications() {
  const user=mockUser(); if(!user) return notConnected();
  return centerApplicationStore.getMy(user);
}
export const getApprovedCenters = () => centerApplicationStore.getApproved();
export const getCenterById = id => centerApplicationStore.getById(id);
// 개발 전용 도구만 호출합니다. 실제 관리자 권한을 흉내 내거나 회원 역할을 변경하지 않습니다.
export function requireMockAdmin() {
  const state=sessionStore.getSnapshot();
  if(!import.meta.env.DEV || state.source!=='mock' || !isAdminSession(state))throw new Error('개발용 관리자 로그인에서만 사용할 수 있습니다. 실제 서버 권한 검증은 별도입니다.');
  return state.user;
}
export const reviewCenterApplication = (id,status,reason='') => {
  const reviewer=requireMockAdmin();
  const row=centerApplicationStore.getSnapshot().applications.find(item=>item.id===id);
  if(!row || !['PENDING','HELD'].includes(row.approvalStatus) || !['APPROVED','REJECTED','HELD'].includes(status))throw new Error('승인 대기 신청만 심사할 수 있습니다. 목록을 다시 확인해 주세요.');
  return centerApplicationStore.review(id,status,reason,reviewer);
};
export const setCenterOperatingStatus=(id,status,reason='')=>{if(!['APPROVED','SUSPENDED'].includes(status))throw new Error('센터 운영 상태를 확인해 주세요.');return governanceStore.centerAction(requireMockAdmin(),id,status==='SUSPENDED',reason);};
export const resetCenterApplications = () => {requireMockAdmin();centerApplicationStore.reset();};

const unwatchGovernance=governanceStore.subscribe(()=>centerApplicationStore.refreshPolicy());
if(import.meta.hot)import.meta.hot.dispose(unwatchGovernance);
