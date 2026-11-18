import { createMemberProfileStore } from './memberProfileStoreCore.js';
import { createMockStorage } from './mockStorage.js';
let storage=null;if(import.meta.env.DEV){try{storage=globalThis.localStorage;}catch{/* 저장 실패는 저장 시 안내합니다. */}}
export const memberProfileStore=createMemberProfileStore({enabled:import.meta.env.DEV,persistence:import.meta.env.DEV?createMockStorage(storage,'playon.dev.memberProfiles.v1'):null});
