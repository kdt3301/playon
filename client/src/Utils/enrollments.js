export function enrollmentState(row){
 if(row.enrollmentStatus==='CANCELLED'||['취소 완료','신청 취소','CANCELLED','CANCELED'].includes(row.status?.replace(/\s*\(예시\)$/,'')))return 'CANCELLED';
 if(row.enrollmentStatus==='APPLIED'||['APPLIED','신청 완료','신청 대기','수강 중','수강 종료'].includes(row.status?.replace(/\s*\(예시\)$/,'')))return 'APPLIED';
 return null;
}
export function normalizeEnrollment(row){
 const state=enrollmentState(row);
 return {...row,...(/\(예시\)$/.test(row.status||'')?{isLegacyFixture:true}:{}),enrollmentStatus:state,status:state==='CANCELLED'?'취소 완료':row.status==='APPLIED'?'신청 완료':row.status};
}
