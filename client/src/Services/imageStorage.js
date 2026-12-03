import { MOCK_MODE } from './apiClient.js';
import { createImageStorage,createIndexedImageRepository } from './imageStorageCore.js';
let factory=null;try{factory=globalThis.indexedDB;}catch{/* 저장소 차단 시 안내를 제공하는 메모리 모드 */}
export const imageStorage=createImageStorage({enabled:MOCK_MODE,repository:MOCK_MODE&&factory?createIndexedImageRepository(factory):null});
if(MOCK_MODE&&typeof window!=='undefined')window.addEventListener('pagehide',event=>{if(!event.persisted)imageStorage.releaseAll();});
if(import.meta.hot)import.meta.hot.dispose(()=>imageStorage.releaseAll());
