import { MOCK_MODE } from './apiClient.js';
import { createMemberProfileStore } from './memberProfileStoreCore.js';
import { createMockStorage } from './mockStorage.js';
let storage=null;if(MOCK_MODE){try{storage=globalThis.localStorage;}catch{/* 저장 실패는 저장 시 안내합니다. */}}
export const memberProfileStore=createMemberProfileStore({enabled:MOCK_MODE,persistence:MOCK_MODE?createMockStorage(storage,'playon.dev.memberProfiles.v1'):null});
