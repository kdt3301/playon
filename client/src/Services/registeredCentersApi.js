import { MOCK_MODE, api, affectedLists, dataRevision } from './apiClient.js';
import { sessionStore } from './sessionStore.js';
import { toCenterView } from './serverCenters.js';
import { centerApplicationStore } from './centerApplicationApi.js';
import { roleOf } from '../Utils/roles.js';

const MOCK_KEY = 'playon.dev.registeredCenters.v1';
const EMPTY = { status: 'idle', items: [], error: null };

let snapshot = EMPTY;
let loadedFor = null;
let requestSeq = 0;
let started = false;
const listeners = new Set();

const publish = next => {
  snapshot = next;
  listeners.forEach(listener => listener());
};

function canRegisterCenter(session) {
  const role = roleOf(session?.user);
  if (!['USER', 'CENTER_OPERATOR'].includes(role)) return false;
  return MOCK_MODE ? Boolean(session?.isMock) : session?.source === 'server';
}

function readMockIds(userId) {
  try {
    const raw = globalThis.localStorage?.getItem(MOCK_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return Array.isArray(parsed?.[userId]) ? parsed[userId] : [];
  } catch {
    return [];
  }
}

function writeMockIds(userId, ids) {
  try {
    const raw = globalThis.localStorage?.getItem(MOCK_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    globalThis.localStorage?.setItem(MOCK_KEY, JSON.stringify({ ...parsed, [userId]: ids }));
  } catch {
    /* 저장소 차단 시 메모리로 유지 */
  }
}

function loadMockCenters(userId) {
  const ids = readMockIds(userId);
  const byId = new Map(centerApplicationStore.getApproved().map(center => [center.id, center]));
  const items = ids.map(id => byId.get(id)).filter(Boolean);
  publish({ status: 'success', items, error: null });
}

async function loadServerCenters(userId) {
  const seq = ++requestSeq;
  try {
    const data = await api.get('/me/registered-centers');
    if (seq !== requestSeq || loadedFor !== userId) return;
    const items = (data?.items || []).map(row => ({
      ...toCenterView(row),
      registeredAt: row.registeredAt || null,
    }));
    publish({ status: 'success', items, error: null });
  } catch (error) {
    if (seq === requestSeq && loadedFor === userId) {
      publish({ status: 'error', items: [], error });
    }
  }
}

function sync() {
  const session = sessionStore.getSnapshot();
  if (session.status === 'loading') {
    if (snapshot.status !== 'loading') publish({ status: 'loading', items: [], error: null });
    return;
  }
  const userId = canRegisterCenter(session) ? session.user.id : null;
  if (userId !== loadedFor) {
    loadedFor = userId;
    requestSeq += 1;
    if (!userId) {
      publish({ status: 'idle', items: [], error: null });
      return;
    }
    if (MOCK_MODE) {
      loadMockCenters(userId);
    } else {
      publish({ status: 'loading', items: [], error: null });
      void loadServerCenters(userId);
    }
  }
}

const REGISTERED_CHANGES = [
  [/^\/me\/registered-centers(\/[^/]+)?$/, ['all']],
  [/^\/admin\/(centers|approval-requests)\//, ['all']],
];

function start() {
  if (started) return;
  started = true;
  sessionStore.subscribe(sync);
  dataRevision.subscribe(change => {
    if (!loadedFor || MOCK_MODE) return;
    if (affectedLists(change?.path, REGISTERED_CHANGES, []).length) {
      void loadServerCenters(loadedFor);
    }
  });
  if (MOCK_MODE) {
    centerApplicationStore.subscribe(() => {
      if (loadedFor) loadMockCenters(loadedFor);
    });
  }
  sync();
}

export const registeredCentersStore = {
  subscribe(listener) {
    start();
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getSnapshot: () => snapshot,
  getServerSnapshot: () => EMPTY,
  reload() {
    if (!loadedFor) return Promise.resolve();
    if (MOCK_MODE) {
      loadMockCenters(loadedFor);
      return Promise.resolve();
    }
    return loadServerCenters(loadedFor);
  },
};

export async function registerUserCenter(centerId) {
  const id = typeof centerId === 'string' ? centerId.trim() : '';
  if (!id) throw new Error('등록할 센터를 선택해 주세요.');
  if (MOCK_MODE) {
    const session = sessionStore.getSnapshot();
    if (!canRegisterCenter(session)) throw new Error('로그인 후 이용할 센터를 등록할 수 있습니다.');
    const existing = readMockIds(session.user.id);
    const next = existing.includes(id) ? existing : [id, ...existing];
    writeMockIds(session.user.id, next);
    loadMockCenters(session.user.id);
    dataRevision.bump({ method: 'POST', path: '/me/registered-centers' });
    return snapshot.items.find(item => item.id === id) || null;
  }
  const result = await api.post('/me/registered-centers', { centerId: id });
  await registeredCentersStore.reload();
  return result;
}

export async function unregisterUserCenter(centerId) {
  const id = typeof centerId === 'string' ? centerId.trim() : '';
  if (!id) throw new Error('해제할 센터를 선택해 주세요.');
  if (MOCK_MODE) {
    const session = sessionStore.getSnapshot();
    if (!canRegisterCenter(session)) throw new Error('로그인 후 센터 등록을 해제할 수 있습니다.');
    const next = readMockIds(session.user.id).filter(item => item !== id);
    writeMockIds(session.user.id, next);
    loadMockCenters(session.user.id);
    dataRevision.bump({ method: 'DELETE', path: `/me/registered-centers/${encodeURIComponent(id)}` });
    return { success: true, centerId: id };
  }
  const result = await api.delete(`/me/registered-centers/${encodeURIComponent(id)}`);
  await registeredCentersStore.reload();
  return result;
}
