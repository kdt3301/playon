import { createGovernanceStore } from './governanceStoreCore.js';
import { createMockStorage } from './mockStorage.js';
let provider={getCenters:()=>[],getResources:()=>[],getWarnings:()=>[]},storage=null;
if(import.meta.env.DEV){try{storage=globalThis.localStorage;}catch{/* Memory only */}}
export function configureGovernance(next){provider=next;}
export const governanceStore=createGovernanceStore({enabled:import.meta.env.DEV,persistence:storage?createMockStorage(storage,'playon.dev.governance.v1'):null,getCenters:()=>provider.getCenters(),getResources:kind=>provider.getResources(kind),getWarnings:id=>provider.getWarnings(id)});
