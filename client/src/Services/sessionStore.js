import { memberProfileStore } from './memberProfileState.js';
import { governanceStore } from './governanceState.js';
import { createMockSessionPersistence } from './mockSessionPersistence.js';
import { MOCK_MODE } from './apiClient.js';
let mockStorage=null;if(MOCK_MODE){try{mockStorage=globalThis.sessionStorage;}catch{/* Memory only */}}
import { getSession, logoutSession } from './sessionApi.js';
import { createSessionStore } from './sessionStoreCore.js';
export const sessionStore = createSessionStore({
  loadSession: getSession,loadProfile:memberProfileStore.get,saveProfile:memberProfileStore.save,
  endSession: logoutSession,
  allowMock: MOCK_MODE,isRestricted:id=>MOCK_MODE&&governanceStore.memberPolicy(id).restricted,
  mockPersistence:MOCK_MODE?createMockSessionPersistence(mockStorage):null,
  loadMockOperator:async()=>{if(!MOCK_MODE)throw new Error('개발 전용입니다.');return(await import('../Data/MockAccounts.js')).mockOperator;},
  loadMockAdmin: async () => {
    if(!MOCK_MODE) throw new Error('운영 환경에서는 Mock 로그인을 제공하지 않습니다.');
    return (await import('../Data/MockAccounts.js')).mockAdmin;
  },
  loadMockMember: async () => {
    if (!MOCK_MODE) throw new Error('운영 환경에서는 Mock 로그인을 제공하지 않습니다.');
    const { mockMember } = await import('../Data/MockMember.js');
    return mockMember;
  },
});
// HMR may replace this singleton without remounting useSession's [] effect.
if(MOCK_MODE&&createMockSessionPersistence(mockStorage).read())sessionStore.ensure();

const unsubscribeRestrictions=governanceStore.subscribe(()=>sessionStore.enforceRestrictions());
if(import.meta.hot)import.meta.hot.dispose(unsubscribeRestrictions);
