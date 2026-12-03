import { MOCK_MODE } from './apiClient.js';
import { createGovernanceStore } from './governanceStoreCore.js';
import { createMockStorage } from './mockStorage.js';
let provider={getCenters:()=>[],getResources:()=>[],getWarnings:()=>[]},storage=null;
if(MOCK_MODE){try{storage=globalThis.localStorage;}catch{/* Memory only */}}
export function configureGovernance(next){provider=next;}
export const governanceStore=createGovernanceStore({enabled:MOCK_MODE,persistence:storage?createMockStorage(storage,'playon.dev.governance.v1'):null,getCenters:()=>provider.getCenters(),getResources:kind=>provider.getResources(kind),getWarnings:id=>provider.getWarnings(id)});
