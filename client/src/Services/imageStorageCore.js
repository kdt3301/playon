import { safeRandomUUID } from '../Utils/randomUuid.js';
// 이미지 Blob만 저장합니다. 인증 정보나 Base64 문자열을 보관하지 않습니다.
export function createIndexedImageRepository(factory){
 let opened;
 function open(){if(!opened)opened=new Promise((resolve,reject)=>{const request=factory.open('playon-dev-media',1);request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('images'))request.result.createObjectStore('images',{keyPath:'id'});};request.onerror=()=>{opened=null;reject(new Error('이미지 저장소를 열지 못했습니다.'));};request.onblocked=()=>{opened=null;reject(new Error('이미지 저장소가 차단되었습니다. 다른 탭을 닫고 다시 시도해 주세요.'));};request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>{db.close();opened=null;};resolve(db);};});return opened;}
 async function transaction(mode,operation){const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction('images',mode),request=operation(tx.objectStore('images'));let result;request.onsuccess=()=>{result=request.result;};tx.oncomplete=()=>resolve(result);tx.onerror=tx.onabort=()=>reject(new Error('이미지 저장 작업에 실패했습니다. 저장 공간과 브라우저 권한을 확인해 주세요.'));});}
 return{put:row=>transaction('readwrite',store=>store.put(row)),get:id=>transaction('readonly',store=>store.get(id)),remove:id=>transaction('readwrite',store=>store.delete(id))};
}
export function createImageStorage({enabled=false,repository=null,createUrl=blob=>URL.createObjectURL(blob),revokeUrl=url=>URL.revokeObjectURL(url)}={}){
 const memory=new Map(),urls=new Set(),listeners=new Set();let warning='';
 function warn(text){warning=text;listeners.forEach(fn=>fn());}
 function check(){if(!enabled)throw new Error('개발 이미지 저장은 개발 환경에서만 사용할 수 있습니다.');}
 return{
  subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},getWarning:()=>warning,persistent:Boolean(repository),
  async put(blob){check();const id=`image-${safeRandomUUID()}`,row={id,blob};try{if(repository){await repository.put(row);warn('');}else{memory.set(id,row);warn('IndexedDB를 사용할 수 없어 이미지는 메모리에만 저장됩니다. 새로고침 후에는 유지되지 않습니다.');}return id;}catch(error){warn(error.message);throw error;}},
  async get(id){check();try{return(repository?await repository.get(id):memory.get(id))?.blob||null;}catch(error){warn(error.message);throw error;}},
  async remove(id){check();if(!id)return;try{if(repository)await repository.remove(id);else memory.delete(id);}catch(error){warn('사용하지 않는 이미지 정리에 실패했습니다. 브라우저 저장소를 확인해 주세요.');throw error;}},
  createUrl(blob){check();const url=createUrl(blob);urls.add(url);return url;},
  releaseUrl(url){if(urls.delete(url))revokeUrl(url);},
  releaseAll(){for(const url of urls)revokeUrl(url);urls.clear();},
 };
}
