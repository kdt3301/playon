import { api, dataRevision } from './apiClient.js';
import { sessionStore } from './sessionStore.js';
import { createListStore } from './storeLists.js';
import { roleOf } from '../Utils/roles.js';

// 서버 모드용 "운영 데이터" 저장소 (5-4)
// - 회원(USER) · 센터 운영자(CENTER_OPERATOR): 내 센터 등록 신청 내역
// - 센터 운영자: 내 센터 · 프로그램 · 시설 · 승인 요청 · 상담 (비공개 포함)
// - 등록·수정·요청이 성공하면 그 변경과 관련된 목록만 다시 불러옵니다. 목록 하나가 실패해도 나머지는 보여 줍니다.
// 화면(useProgramData → OperatorPage, OperatorFacilities, ApprovalRequests 등)은 이 snapshot 을 읽습니다.

const EMPTY = { centers: [], programs: [], facilities: [], requests: [], consultations: [], applications: [] };
export const operatorListLabels = { centers: '내 센터', programs: '프로그램', facilities: '시설', requests: '승인 요청', consultations: '상담', applications: '센터 등록 신청' };
const items = async path => (await api.get(path)).items;
// 운영자 센터 응답 → 기존 화면 모델 (Mock programStore.getOwnedCenters 와 같은 필드)
const toOwnedCenter = row => ({ ...row, detailAddress: row.detailAddress || '', sports: row.sports || [] });

function loadersFor(role) {
  const loaders = { applications: () => items('/me/center-applications') };
  if (role !== 'CENTER_OPERATOR') return loaders;
  return {
    ...loaders,
    centers: async () => (await items('/operator/centers')).map(toOwnedCenter),
    programs: () => items('/operator/programs'),
    facilities: () => items('/operator/facilities'),
    requests: () => items('/approval-requests'),
    consultations: () => items('/operator/consultations'),
  };
}

// 변경 주소 → 다시 불러올 목록 (해당 없으면 전부)
const RULES = [
  [/^\/programs(\/[^/]+(\/visibility)?)?$/, ['programs']], // 프로그램 등록·수정·활성화/비활성화
  [/^\/facilities(\/[^/]+(\/visibility)?)?$/, ['facilities']], // 시설 등록·수정·활성화/비활성화
  [/^\/approval-requests$/, ['requests']],
  [/^\/operator\/consultations\//, ['consultations']],
  [/^\/center-applications$/, ['applications']],
  [/^\/centers\/[^/]+$/, ['centers']],
  [/^\/operator\/facilities\//, []], // 차단·해제: 예약·차단 표(useQuery)가 따로 다시 조회
  [/^\/(inquiries|images|me$|auth\/)/, []],
];

const operatorData = createListStore({
  loadersFor,
  rules: RULES,
  empty: EMPTY,
  keyOf(session) {
    const role = roleOf(session.user);
    if (session.source !== 'server' || !['USER', 'CENTER_OPERATOR'].includes(role)) return null;
    return { key: `${session.user.id}:${role}`, role };
  },
});

let started = false;
function start() {
  if (started) return;
  started = true;
  sessionStore.subscribe(() => operatorData.sync(sessionStore.getSnapshot()));
  dataRevision.subscribe(operatorData.onChange);
  operatorData.sync(sessionStore.getSnapshot());
}

export const serverOperatorData = {
  ...operatorData.store,
  subscribe(listener) { start(); return operatorData.store.subscribe(listener); },
};
