// 프론트엔드 화면 상태 저장소입니다. 인증/인가를 보장하지 않으며 서버 검증이 필수입니다.
import { roleOf } from '../Utils/roles.js';
export function createSessionStore({ loadSession, endSession, allowMock = false, loadMockMember, loadMockAdmin,loadMockOperator,mockPersistence=null,isRestricted=()=>false,loadProfile=()=>({}),saveProfile=null }) {
  let snapshot = { status: 'loading', user: null, data: null, error: null, source: null };
  const initial = snapshot;
  let started = false;
  let version = 0;
  const listeners = new Set();
  function publish(next) { snapshot = next; listeners.forEach(listener => listener()); }
  function setUser(user, source) { if(user&&source==='mock'&&['USER','CENTER_OPERATOR'].includes(roleOf(user))){const profile=loadProfile(user.id);if(Object.keys(profile).length)user={...user,...profile};} if(user&&source==='mock'&&isRestricted(user.id))throw new Error('이용 제한된 계정입니다.'); if(allowMock)mockPersistence?.write(user&&source==='mock'?roleOf(user):null);publish({ status: 'success', user, data: user, error: null, source: user ? source : null }); }
  async function refresh() {
    started = true;
    const request = ++version;
    publish({ status: 'loading', user: null, data: null, error: null, source: null });
    try { const role=allowMock?mockPersistence?.read():null;const loader={USER:loadMockMember,ADMIN:loadMockAdmin,CENTER_OPERATOR:loadMockOperator}[role];if(loader){const saved=await loader();if(!saved?.isMock||roleOf(saved)!==role)throw new Error('잘못된 개발용 세션입니다.');if(request===version)setUser(saved,'mock');return;} const user = await loadSession(); if (request === version) setUser(user, 'server'); }
    catch (error) {
      if (request === version) publish({ status: error.name === 'ApiNotConnectedError' ? 'unavailable' : 'error', user: null, data: null, error, source: null });
    }
  }
  return {
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    getSnapshot: () => snapshot,
    getServerSnapshot: () => initial,
    ensure() { if (!started) { started = true; void refresh(); } },
    refresh,
    enforceRestrictions(){if(snapshot.source==='mock'&&snapshot.user&&isRestricted(snapshot.user.id)){version++;started=true;setUser(null,null);}},
    async loginMock() {
      if (!allowMock) throw new Error('개발 환경에서만 Mock 로그인을 사용할 수 있습니다.');
      started = true;
      const request = ++version;
      const user = await loadMockMember();
      if (roleOf(user) !== 'USER' || !user.isMock) throw new Error('일반 회원 테스트 데이터만 사용할 수 있습니다.');
      if (request === version) setUser(user, 'mock');
    },
    async loginMockAdmin() {
      if (!allowMock || !loadMockAdmin) throw new Error('개발 환경에서만 관리자 Mock 로그인을 사용할 수 있습니다.');
      started=true;
      const request=++version;
      const user=await loadMockAdmin();
      if(user.role!=='ADMIN' || !user.isMock) throw new Error('관리자 테스트 데이터가 올바르지 않습니다.');
      if(request===version)setUser(user,'mock');
    },
    async loginMockOperator(){
      if(!allowMock||!loadMockOperator)throw new Error('개발 환경에서만 운영자 Mock 로그인을 사용할 수 있습니다.');
      started=true;const request=++version;const user=await loadMockOperator();
      if(roleOf(user)!=='CENTER_OPERATOR'||!user.isMock)throw new Error('운영자 테스트 계정이 올바르지 않습니다.');
      if(request===version)setUser(user,'mock');
    },
    updateMockProfile(values){if(!allowMock||snapshot.source!=='mock'||!['USER','CENTER_OPERATOR'].includes(roleOf(snapshot.user))||!saveProfile||isRestricted(snapshot.user.id))throw new Error('현재 회원의 정보만 수정할 수 있습니다.');const profile=saveProfile(snapshot.user.id,values);setUser({...snapshot.user,...profile},'mock');return snapshot.user;},
    async logout() {
      const request = ++version;
      if(allowMock)mockPersistence?.write(null);
      // Mock 선택 역할과 메모리 상태를 폐기합니다. 서버 세션은 실제 로그아웃 API 성공 후 초기화합니다.
      if (snapshot.user && snapshot.source === 'server') await endSession();
      if (request === version) { started = true; setUser(null, null); }
    },
  };
}
