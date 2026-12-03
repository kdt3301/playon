import { api, dataRevision } from './apiClient.js';
import { sessionStore } from './sessionStore.js';
import { createListStore } from './storeLists.js';
import { isAdminSession } from '../Utils/roles.js';

// 서버 모드용 "관리자 데이터" 저장소 (5-5)
// 홈페이지 관리자로 로그인하면 센터 신청·센터·회원·프로그램·시설·승인 요청·조치 기록을 받아 둡니다.
// - 대시보드 숫자는 이 목록으로 화면에서 계산합니다 (통계 전용 API 없음, 사용자 결정).
// - 심사·제한·공개 전환이 성공하면 그 변경과 관련된 목록만 다시 불러옵니다. 목록 하나가 실패해도 나머지는 보여 줍니다.

const EMPTY = { applications: [], centers: [], members: [], programs: [], facilities: [], requests: [], audits: [] };
export const adminListLabels = { applications: '센터 등록 신청', centers: '센터', members: '회원', programs: '프로그램', facilities: '시설', requests: '승인 요청', audits: '조치 기록' };
const items = async (path, query) => (await api.get(path, { query })).items;

// 서버 센터 → 기존 관리자 화면 모델 (Mock managedCenters 와 같은 필드: 운영 중지는 approvalStatus SUSPENDED, 삭제는 softDeleted)
export const toAdminCenter = row => ({
  ...row,
  sports: row.sports || [],
  approvalStatus: row.deletedAt ? 'APPROVED' : row.operationStatus === 'SUSPENDED' ? 'SUSPENDED' : row.approvalStatus,
  softDeleted: Boolean(row.deletedAt),
  governanceReason: row.suspendedReason || '',
});

const LOADERS = {
  applications: () => items('/admin/center-applications', { size: 100 }),
  centers: async () => (await items('/admin/centers', { size: 100 })).map(toAdminCenter),
  members: () => items('/admin/members', { size: 100 }),
  programs: () => items('/admin/programs', { size: 100 }),
  facilities: () => items('/admin/facilities', { size: 100 }),
  requests: () => items('/approval-requests'),
  audits: () => items('/admin/audit-logs', { size: 100 }),
};

// 관리자 조치 주소 → 다시 불러올 목록 (해당 없으면 전부)
const RULES = [
  [/^\/admin\/center-applications\//, ['applications', 'centers', 'members', 'audits']], // 승인 시 센터 생성·역할 변경
  [/^\/admin\/centers\//, ['centers', 'audits']],
  [/^\/admin\/members\//, ['members', 'audits']],
  [/^\/admin\/(programs|facilities)\//, ['programs', 'facilities', 'audits']],
  [/^\/admin\/approval-requests\//, ['requests', 'programs', 'facilities', 'centers', 'members', 'audits']],
  [/^\/notices/, ['audits']],
  [/^\/(admin\/inquiries|inquiries|images|auth\/|me$)/, []],
];

const adminData = createListStore({
  loadersFor: () => LOADERS,
  rules: RULES,
  empty: EMPTY,
  keyOf: session => (session.source === 'server' && isAdminSession(session) ? { key: session.user.id, role: 'ADMIN' } : null),
});

let started = false;
function start() {
  if (started) return;
  started = true;
  sessionStore.subscribe(() => adminData.sync(sessionStore.getSnapshot()));
  dataRevision.subscribe(adminData.onChange);
  adminData.sync(sessionStore.getSnapshot());
}

export const serverAdminData = {
  ...adminData.store,
  subscribe(listener) { start(); return adminData.store.subscribe(listener); },
};
