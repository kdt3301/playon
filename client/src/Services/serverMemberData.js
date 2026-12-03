import { api, affectedLists, dataRevision } from './apiClient.js';
import { sessionStore } from './sessionStore.js';
import { roleOf } from '../Utils/roles.js';

// 서버 모드용 "내 데이터" 저장소 (5-3)
// 기존 Mock 의 programStore.getMyDashboard() 와 같은 모양 { enrollments, facilities, consultations } 을 서버에서 받아 둡니다.
// - 일반 회원(USER) 및 센터 운영자(CENTER_OPERATOR)로 로그인했을 때 불러옵니다.
// - 등록·변경·취소가 성공하면(dataRevision) 자동으로 다시 불러옵니다.
// 화면(useProgramData → MyPage, ProgramPage, ConsultationRecords 등)은 기존처럼 dashboard 를 읽습니다.

let snapshot = null; // null = 불러오지 않음(비회원·관리자) / { status, enrollments, facilities, consultations }
let loadedFor = null;
let request = 0;
const listeners = new Set();
const publish = next => { snapshot = next; listeners.forEach(listener => listener()); };

// GET /me/program-applications + /me/facility-reservations + /me/consultations (동시에)
export async function fetchMemberData({ signal } = {}) {
  const [enrollments, facilities, consultations] = await Promise.all([
    api.get('/me/program-applications', { signal }),
    api.get('/me/facility-reservations', { signal }),
    api.get('/me/consultations', { signal }),
  ]);
  return { isMock: false, enrollments: enrollments.items, facilities: facilities.items, consultations: consultations.items };
}

async function load(userId) {
  const id = ++request;
  try {
    const data = await fetchMemberData();
    if (id !== request || loadedFor !== userId) return;
    publish({ status: 'success', ...data });
  } catch (error) {
    if (id === request && loadedFor === userId) publish({ status: 'error', error, isMock: false, enrollments: [], facilities: [], consultations: [] });
  }
}

function sync() {
  const session = sessionStore.getSnapshot();
  const userId = session.source === 'server' && ['USER', 'CENTER_OPERATOR'].includes(roleOf(session.user)) ? session.user.id : null;
  if (userId !== loadedFor) {
    loadedFor = userId;
    request += 1;
    publish(userId ? { status: 'loading', isMock: false, enrollments: [], facilities: [], consultations: [] } : null);
    if (userId) void load(userId);
  }
}

const MEMBER_CHANGES = [
  [/^\/programs\/[^/]+\/(applications|consultations)$/, ['all']],
  [/^\/facilities\/[^/]+\/reservations$/, ['all']],
  [/^\/(program-applications|facility-reservations|consultations)\//, ['all']],
];
let started = false;
function start() {
  if (started) return;
  started = true;
  sessionStore.subscribe(sync);
  // 수강 신청·취소, 시설 예약·변경·취소, 상담 신청·취소·확정일 때만 다시 불러옴 (문의 작성·내 정보 수정 등은 무관)
  dataRevision.subscribe(change => { if (loadedFor && affectedLists(change?.path, MEMBER_CHANGES, []).length) void load(loadedFor); });
  sync();
}

export const serverMemberData = {
  subscribe(listener) { start(); listeners.add(listener); return () => listeners.delete(listener); },
  getSnapshot: () => snapshot,
  getServerSnapshot: () => null,
  reload: () => (loadedFor ? load(loadedFor) : Promise.resolve()),
};
