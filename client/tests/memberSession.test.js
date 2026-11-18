import assert from 'node:assert/strict';
import test from 'node:test';
import { createSessionStore } from '../src/Services/sessionStoreCore.js';
import { mockMember, mockEnrollments, mockFacilityReservations } from '../src/Data/MockMember.js';
import { mockCenters } from '../src/Data/MockCenters.js';
import { resolveRoute } from '../src/Services/routeUtils.js';

const makeStore = (options = {}) => createSessionStore({ loadSession: async () => null, endSession: async () => {}, allowMock: true, loadMockMember: async () => mockMember, ...options });

test('guest, mock member and logout transitions notify all session consumers', async () => {
  const store = makeStore();
  let updates=0;
  const unsubscribe=store.subscribe(()=>updates++);
  await store.refresh();
  assert.equal(store.getSnapshot().user,null);
  await store.loginMock();
  assert.equal(store.getSnapshot().user,mockMember);
  assert.equal(store.getSnapshot().source,'mock');
  await store.logout();
  assert.equal(store.getSnapshot().user,null);
  assert.equal(store.getSnapshot().source,null);
  assert.ok(updates>=4);
  unsubscribe();
});

test('production gate refuses mock login without loading dummy data', async () => {
  let called=false;
  const store=makeStore({allowMock:false,loadMockMember:async()=>{called=true;return mockMember;}});
  await assert.rejects(store.loginMock());
  assert.equal(called,false);
  assert.equal(store.getSnapshot().user,null);
});

test('late server responses cannot replace mock login and logout wins pending requests', async () => {
  let finish;
  const store=makeStore({loadSession:()=>new Promise(resolve=>{finish=resolve;})});
  const refresh=store.refresh();
  await store.loginMock();
  finish({displayName:'server test',role:'member'});
  await refresh;
  assert.equal(store.getSnapshot().source,'mock');
  let finishMock;
  const other=makeStore({loadMockMember:()=>new Promise(resolve=>{finishMock=resolve;})});
  const login=other.loginMock();
  await other.logout();
  finishMock(mockMember);
  await login;
  assert.equal(other.getSnapshot().user,null);
});

test('mock loader cannot grant administrator privileges', async () => {
  const store=makeStore({loadMockMember:async()=>({...mockMember,role:'admin'})});
  await assert.rejects(store.loginMock());
  assert.equal(store.getSnapshot().user,null);
});

test('failed real logout preserves the current server session', async () => {
  const store=makeStore({loadSession:async()=>({id:'server-test',role:'member'}),endSession:async()=>{throw new Error('test failure');}});
  await store.refresh();
  await assert.rejects(store.logout());
  assert.equal(store.getSnapshot().user.id,'server-test');
});

test('member examples reuse existing centers and contain no authentication secrets', () => {
  assert.ok(mockEnrollments.length>=2 && mockEnrollments.length<=3);
  assert.ok(mockFacilityReservations.length>=2 && mockFacilityReservations.length<=3);
  for(const item of [...mockEnrollments,...mockFacilityReservations]) assert.equal(item.centerName,mockCenters.find(center=>center.id===item.centerId).name);
  for(const object of [mockMember,...mockEnrollments,...mockFacilityReservations]) assert.ok(!Object.keys(object).some(key=>/password|token|secret/i.test(key)));
  assert.deepEqual(resolveRoute('#/mypage'),{page:'mypage'});
  assert.deepEqual(resolveRoute('#/mypage/profile'),{page:'member-profile'});
});
