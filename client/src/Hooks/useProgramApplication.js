import { useState } from 'react';
import { applyProgram } from '../Services/programApi.js';
import useToast from './useToast.js';
export default function useProgramApplication(){
 const [confirmation,setConfirmation]=useState(null),toast=useToast();
 function request(program){setConfirmation({...program});}
 async function confirm(){
  if(!confirmation)throw new Error('신청할 프로그램을 다시 선택해 주세요.');
  try{const result=await applyProgram(confirmation.id);toast.show(result.isMock?`신청번호 ${result.displayNumber}: 이 기기에 저장했습니다.`:`수강신청이 완료되었습니다. (신청번호 ${result.displayNumber})`,'success');return result;}
  catch(error){toast.show(error.message||'수강신청을 처리하지 못했습니다.');throw error;}
 }
 return {confirmation,request,confirm,close:()=>setConfirmation(null),toast};
}
