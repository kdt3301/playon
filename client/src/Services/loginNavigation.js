import { roleOf } from '../Utils/roles.js';
import { safeRandomUUID } from '../Utils/randomUuid.js';
const publicReturn=/^#\/(?:main|support|centers(?:\/[A-Za-z0-9_-]+)?|programs(?:\/[A-Za-z0-9_-]+)?|facilities(?:\/[A-Za-z0-9_-]+)?|schedules)$/;
const protectedReturn=/^#\/(?:mypage(?:\/profile)?|center-register|operator|admin(?:\/(?:applications|centers|members|notices|inquiries|programs|facilities|content))?|reservations(?:\/[A-Za-z0-9_-]+)?)$/;
export function createLoginNavigation(storage=null){
 let destination=null;
 return{
  remember(hash){if(typeof hash!=='string'||!publicReturn.test(hash)&&!protectedReturn.test(hash))return false;destination=hash;try{storage?.setItem('playon.loginReturn',hash);}catch{/* 메모리로 유지 */}return true;},
  consume(user){let saved=destination;try{saved=saved||storage?.getItem('playon.loginReturn');storage?.removeItem('playon.loginReturn');}catch{/* 메모리로 동작 */}destination=null;
   if(!saved||!publicReturn.test(saved)&&!protectedReturn.test(saved))return '#/main';
   const role=roleOf(user);if(saved==='#/center-register'&&!['USER','CENTER_OPERATOR'].includes(role))return '#/main';if(saved.startsWith('#/admin')&&role!=='ADMIN')return '#/main';if(/^#\/(mypage|reservations)/.test(saved)&&!['USER','CENTER_OPERATOR'].includes(role))return '#/main';if(saved==='#/operator'&&!['USER','CENTER_OPERATOR'].includes(role))return '#/main';return saved;
  },
 };
}
let storage=null;try{storage=globalThis.sessionStorage;}catch{/* 브라우저 저장 차단 */}
export const loginNavigation=createLoginNavigation(storage);
let notice=null;const listeners=new Set();
export const loginNotice={subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},getSnapshot:()=>notice,getServerSnapshot:()=>null,show(message){notice={id:safeRandomUUID(),message,type:'success'};listeners.forEach(fn=>fn());},close(){notice=null;listeners.forEach(fn=>fn());}};
