import { affectedLists } from './apiClient.js';

// 운영자·관리자 데이터 저장소 공통: 여러 목록을 이름별로 불러와 하나의 snapshot 으로 합칩니다.
// - 목록 하나가 실패해도 나머지는 보여 주고, 실패한 목록 이름은 snapshot.failed 에 남깁니다. (Promise.allSettled)
// - 변경 신호가 오면 그 변경과 관련된 목록만 다시 불러옵니다 (rules → affectedLists).
// - 같은 목록을 두 번 요청하면 마지막 요청 결과만 반영합니다 (목록별 번호표).
export function createListStore({ loadersFor, rules, empty, keyOf }) {
  let snapshot = null;
  let loadedFor = null;
  let role = null;
  let tickets = {};
  const listeners = new Set();
  const publish = next => { snapshot = next; listeners.forEach(listener => listener()); };

  async function load(names) {
    const key = loadedFor;
    const loaders = loadersFor(role);
    const wanted = (names || Object.keys(loaders)).filter(name => loaders[name]);
    if (!key || !wanted.length) return;
    const ticket = Object.fromEntries(wanted.map(name => [name, (tickets[name] = (tickets[name] || 0) + 1)]));
    const results = await Promise.allSettled(wanted.map(name => loaders[name]()));
    if (key !== loadedFor) return; // 그 사이 로그아웃·계정 변경
    const next = { ...(snapshot || empty), role, failed: { ...(snapshot?.failed || {}) } };
    results.forEach((result, index) => {
      const name = wanted[index];
      if (tickets[name] !== ticket[name]) return; // 더 나중 요청이 있음
      if (result.status === 'fulfilled') { next[name] = result.value; delete next.failed[name]; }
      else next.failed[name] = result.reason;
    });
    const ok = Object.keys(loaders).some(name => !next.failed[name]);
    publish({ ...next, status: ok ? 'success' : 'error', error: ok ? null : Object.values(next.failed)[0] });
  }

  function sync(session) {
    const next = keyOf(session);
    if ((next?.key ?? null) === loadedFor) return;
    loadedFor = next?.key ?? null;
    role = next?.role ?? null;
    tickets = {};
    publish(loadedFor ? { status: 'loading', role, failed: {}, ...empty } : null);
    if (loadedFor) void load();
  }

  return {
    sync,
    onChange(change) { if (loadedFor) void load(affectedLists(change?.path, rules, null)); },
    store: {
      subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
      getSnapshot: () => snapshot,
      getServerSnapshot: () => null,
      reload: () => load(),
    },
  };
}
