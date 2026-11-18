import { ongoingReservations } from './recordHistory.js';
// 기존 3행 카드 크기를 유지하면서 수강·대관이 모두 있으면 두 유형을 함께 요약합니다.
export function reservationPreview(input){
 const records=ongoingReservations(input);
 const chosen=records.slice(0,3);
 const missing=records.find(row=>!chosen.some(item=>item.kind===row.kind));
 if(missing){if(chosen.length===3)chosen[2]=missing;else chosen.push(missing);}
 return chosen.sort((a,b)=>records.indexOf(a)-records.indexOf(b));
}
