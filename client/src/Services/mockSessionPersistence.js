// DEV only, tab/origin scoped. Saves a selected TEST ROLE, never credentials or user input.
export function createMockSessionPersistence(storage){
 const key='playon.dev.sessionRole.v1';
 return {read(){try{const role=storage?.getItem(key);return ['USER','ADMIN','CENTER_OPERATOR'].includes(role)?role:null;}catch{return null;}},write(role){try{if(role)storage?.setItem(key,role);else storage?.removeItem(key);}catch{/* Memory session still works if browser storage is unavailable. */}}};
}
