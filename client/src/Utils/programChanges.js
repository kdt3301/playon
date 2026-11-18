export const managedStatus=row=>row?.managementStatus||'ACTIVE';
const labels={startDate:'운영 시작일',endDate:'운영 종료일',weekdays:'수업 요일',startTime:'수업 시작',endTime:'수업 종료',capacity:'정원',fee:'수강료'};
export function programChanges(before,after){
 if(!before)return[];
 return Object.entries(labels).flatMap(([key,label])=>{const a=key==='weekdays'?[...(before[key]||[])].sort().join(','):String(before[key]),b=key==='weekdays'?[...(after[key]||[])].sort().join(','):String(after[key]);return a===b?[]:[[label,`${a} → ${b}`]];});
}
