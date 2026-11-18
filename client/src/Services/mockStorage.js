// 개발 데이터 전용 저장 경계입니다. 인증 상태/비밀번호/토큰은 이 저장소에 전달하지 않습니다.
export function createMockStorage(storage,key) {
 let error='',readToken;
 return {
  read(){try{readToken=storage?.getItem(key)??null;return readToken?JSON.parse(readToken):null;}catch{readToken=undefined;error='저장된 개발 데이터를 읽지 못했습니다.';return null;}},
  getReadToken:()=>readToken,
  // 동기 비교만으로 탭 간 원자성을 보장하지 않습니다. 브라우저 쓰기는 Web Locks와 함께 사용합니다.
  hasChanged(token){try{return Boolean(storage)&&(storage.getItem(key)??null)!==token;}catch{return true;}},
  writeIfUnchanged(value,token){
   try{
    if(!storage||token===undefined)throw new Error('저장소를 확인할 수 없어 변경을 저장하지 않았습니다.');
    if((storage.getItem(key)??null)!==token){const conflict=new Error('다른 탭에서 데이터가 변경되었습니다. 새로고침 후 내용을 확인하고 다시 시도해 주세요.');conflict.code='MOCK_STORAGE_CONFLICT';throw conflict;}
    const raw=JSON.stringify(value);storage.setItem(key,raw);
    if(storage.getItem(key)!==raw)throw new Error('저장 충돌로 변경 결과를 확인하지 못했습니다. 새로고침 후 확인해 주세요.');
    error='';return raw;
   }catch(cause){error=cause.code==='MOCK_STORAGE_CONFLICT'?cause.message:'저장에 실패하여 작업을 완료하지 않았습니다. '+cause.message;throw cause;}
  },
  write(value){try{if(!storage)throw new Error();storage.setItem(key,JSON.stringify(value));error='';}catch{error='브라우저 저장이 불가능하여 현재 메모리에만 반영됩니다.';}},
  clear(){try{storage?.removeItem(key);}catch{error='브라우저 저장 데이터를 삭제하지 못했습니다.';}},
  getError:()=>error,
 };
}

export function subscribeMockStorageChanges(target,storage,key,onChange){
 const listener=event=>{if(event.storageArea===storage&&(event.key===null||event.key===key))onChange();};
 target.addEventListener('storage',listener);
 return()=>target.removeEventListener('storage',listener);
}
