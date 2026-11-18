// 화면별 배열을 복제하지 않고 같은 저장 기록에서 표시할 내역만 선택합니다.
export const isExampleRecord=row=>row.isLegacyFixture===true||/\(예시\)$/.test(row.status||'');
export const isCancelledRecord=row=>row.enrollmentStatus==='CANCELLED'||row.reservationStatus==='CANCELLED'||/^(취소 완료|신청 취소|예약 취소|상담 취소|CANCELLED|CANCELED)(?:\s*\(예시\))?$/.test(row.status||'');
export const historyRecords=(rows,cancelled=false)=>rows.filter(row=>isCancelledRecord(row)===cancelled);
export const actualRecordCount=rows=>rows.filter(row=>!isExampleRecord(row)).length;
export function courseConsultations(rows,enrollments){return rows.filter(row=>row.status!=='수강 확정'||!enrollments.some(item=>item.id===row.confirmedApplicationId));}
export const ongoingReservations=rows=>rows.filter(row=>!isCancelledRecord(row)&&!isExampleRecord(row)&&!['수강 종료','수강 종료 (예시)','수강 확정'].includes(row.status));
