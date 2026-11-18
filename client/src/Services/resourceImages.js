import { imageStorage } from './imageStorage.js';
import { validateCenterImage } from '../Utils/centerApplications.js';
// 실패한 새 Blob만 정리합니다. 기존 이미지 Blob은 이번 데이터 보존 작업에서 삭제하지 않습니다.
export async function saveResourceImage(file,previous,save){
 if(!file)return save(previous?.imageId||null);
 const error=validateCenterImage(file);if(error)throw new Error(error);
 const imageId=await imageStorage.put(file);let result;
 try{result=save(imageId);}catch(error){await imageStorage.remove(imageId).catch(()=>{});throw error;}
 return result;
}
