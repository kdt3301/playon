import { roleOf } from '../Utils/roles.js';
import { applicationType,activeConsultation,validateConsultation } from '../Utils/consultations.js';
import { safeRandomUUID } from '../Utils/randomUuid.js';
// Mock checks improve UX only. Server must verify identity, ownership and capacity atomically.
export function createConsultationDomain({getRows,getProgram,getOwnedCenters,requireMember,requireOwner,hasEnrollment,makeEnrollment,commit,now,allocateNumber=()=>undefined}){
 const memberView=row=>{const {memo,history,...visible}=row;void memo;void history;return {...visible};};
 function consultationOwner(user){if(!user?.isMock||!['USER','CENTER_OPERATOR'].includes(roleOf(user)))throw new Error('상담은 소유 센터 운영자만 처리할 수 있습니다.');}
 function ownedRow(user,id){consultationOwner(user);const row=getRows().find(item=>item.id===id);if(!row)throw new Error('상담을 찾을 수 없습니다.');requireOwner(user,row.centerId,row.centerBinding);return row;}
 function myRow(user,id){requireMember(user);const row=getRows().find(item=>item.id===id&&item.memberId===user.id);if(!row)throw new Error('본인 상담만 관리할 수 있습니다.');return row;}
 function change(row,values,enrollment){const stamp=now().toISOString(),next={...row,...values,...(values.status==='상담 취소'?{cancelledAt:row.cancelledAt||stamp}:{}),updatedAt:stamp,history:[...(row.history||[]),{status:values.status||row.status,at:stamp}]};commit(getRows().map(item=>item.id===row.id?next:item),enrollment);return memberView(next);}
 return {
  getMyConsultations(user){requireMember(user);return getRows().filter(row=>row.memberId===user.id).map(memberView);},
  getOperatorConsultations(user){consultationOwner(user);return getRows().filter(row=>getOwnedCenters(user).some(center=>center.id===row.centerId&&center.binding===row.centerBinding)).map(row=>({...row,history:[...(row.history||[])]}));},
  requestConsultation(user,id,values){
   requireMember(user);const program=getProgram(id);if(!program||applicationType(program)!=='consultation'||!program.canApply)throw new Error('상담 신청 가능한 프로그램이 아닙니다.');
   if(hasEnrollment(user,id)||getRows().some(row=>row.memberId===user.id&&row.programId===id&&activeConsultation(row)))throw new Error('이미 신청한 수강 또는 활성 상담이 있습니다.');
   const errors=validateConsultation(values);if(Object.keys(errors).length)throw new Error(Object.values(errors)[0]);
   const stamp=now().toISOString(),row={id:`consultation-${safeRandomUUID()}`,programId:id,centerId:program.centerId,centerBinding:program.centerBinding,programName:program.name,centerName:program.centerName,memberId:user.id,memberName:user.displayName||'회원',contact:values.contact.trim(),consultationMethod:values.consultationMethod,preferredContactTime:(values.preferredContactTime||'').trim(),message:(values.message||'').trim(),status:'상담 접수',consentedAt:stamp,createdAt:stamp,updatedAt:stamp,confirmedApplicationId:null,memo:'',history:[{status:'상담 접수',at:stamp}],isMock:true};
   row.displayNumber=allocateNumber('S');commit([...getRows(),row]);return memberView(row);
  },
  updateConsultation(user,id,{status,memo}={}){
   const row=ownedRow(user,id),allowed={'상담 접수':['상담 진행 중','상담 완료','상담 취소'],'상담 진행 중':['상담 완료','상담 취소'],'상담 완료':['상담 취소']};
   if(['수강 확정','상담 취소'].includes(row.status)||status&&!(allowed[row.status]||[]).includes(status))throw new Error('허용되지 않은 상담 상태 변경입니다. 회원 동의 없이 수강 확정할 수 없습니다.');
   if(memo!==undefined&&(typeof memo!=='string'||memo.length>1000))throw new Error('메모는 1000자 이내로 입력해 주세요.');
   return change(row,{status:status||row.status,...(typeof memo==='string'?{memo:memo.trim()}:{})});
  },
  cancelConsultation(user,id){const row=myRow(user,id);if(!activeConsultation(row))throw new Error('취소할 수 없는 상담입니다.');return change(row,{status:'상담 취소'});},
  confirmConsultation(user,id){
   const row=myRow(user,id);if(row.status!=='상담 완료'||row.confirmedApplicationId)throw new Error('상담 완료 후 본인만 수강 확정에 동의할 수 있습니다.');
   const program=getProgram(row.programId);if(!program||program.centerBinding!==row.centerBinding||applicationType(program)!=='consultation')throw new Error('운영 정보를 다시 확인해 주세요.');
   // Uses the SAME enrollment factory as direct application; no separate capacity counter.
   const enrollment=makeEnrollment(user,row.programId);
   change(row,{status:'수강 확정',confirmedApplicationId:enrollment.id,memberAgreedAt:now().toISOString()},enrollment);return enrollment;
  },
 };
}
