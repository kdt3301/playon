export const applicationType=program=>program?.applicationType||'direct';
export const applicationTypeLabel=program=>applicationType(program)==='consultation'?'상담 후 수강신청':'즉시 수강신청';
export const consultationStatuses=['상담 접수','상담 진행 중','상담 완료','수강 확정','상담 취소'];
export const activeConsultation=row=>!['상담 취소','수강 확정'].includes(row.status);
export function validateConsultation(values){
 const errors={};
 if(!/^0\d{1,2}-?\d{3,4}-?\d{4}$/.test(values.contact?.trim()||''))errors.contact='올바른 연락처를 입력해 주세요.';
 if(!['전화 상담','방문 상담'].includes(values.consultationMethod))errors.consultationMethod='상담 방식을 선택해 주세요.';
 if(values.consent!==true)errors.consent='개인정보 수집·이용에 동의해 주세요.';
 if((values.message||'').length>1000)errors.message='문의 내용은 1000자 이내로 입력해 주세요.';
 if((values.preferredContactTime||'').length>100)errors.preferredContactTime='희망 시간대는 100자 이내로 입력해 주세요.';
 return errors;
}
