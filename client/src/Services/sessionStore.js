import { memberProfileStore } from './memberProfileState.js';
import { governanceStore } from './governanceState.js';
import { createMockSessionPersistence } from './mockSessionPersistence.js';
let mockStorage=null;if(import.meta.env.DEV){try{mockStorage=globalThis.sessionStorage;}catch{/* Memory only */}}
import { getSession, logoutSession } from './sessionApi.js';
import { createSessionStore } from './sessionStoreCore.js';
export const sessionStore = createSessionStore({
  loadSession: getSession,loadProfile:memberProfileStore.get,saveProfile:memberProfileStore.save,
  endSession: logoutSession,
  allowMock: import.meta.env.DEV,isRestricted:id=>import.meta.env.DEV&&governanceStore.memberPolicy(id).restricted,
  mockPersistence:import.meta.env.DEV?createMockSessionPersistence(mockStorage):null,
  loadMockOperator:async()=>{if(!import.meta.env.DEV)throw new Error('개발 전용입니다.');return(await import('../Data/MockAccounts.js')).mockOperator;},
  loadMockAdmin: async () => {
    if(!import.meta.env.DEV) throw new Error('운영 환경에서는 Mock 로그인을 제공하지 않습니다.');
    return (await import('../Data/MockAccounts.js')).mockAdmin;
  },
  loadMockMember: async () => {
    if (!import.meta.env.DEV) throw new Error('운영 환경에서는 Mock 로그인을 제공하지 않습니다.');
    const { mockMember } = await import('../Data/MockMember.js');
    return mockMember;
  },
});
// HMR may replace this singleton without remounting useSession's [] effect.
if(import.meta.env.DEV&&createMockSessionPersistence(mockStorage).read())sessionStore.ensure();

const unsubscribeRestrictions=governanceStore.subscribe(()=>sessionStore.enforceRestrictions());
if(import.meta.hot)import.meta.hot.dispose(unsubscribeRestrictions);
