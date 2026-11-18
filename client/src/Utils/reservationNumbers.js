import { koreaToday } from './programs.js';
export const validReservationNumber=value=>typeof value==='string'&&/^[CFS]-(?:\d{8}|L)-\d{4,}$/.test(value);
export const reservationNumber=row=>validReservationNumber(row.displayNumber)?row.displayNumber:'번호 확인 중';
// Counters are committed with the record, not in an independent storage key.
export function nextReservationNumber(kind,now,counters,records){
 if(!['C','F','S'].includes(kind))throw new Error('잘못된 예약번호 유형입니다.');
 const key=`${kind}-${koreaToday(now).replaceAll('-','')}`;
 let last=Number.isSafeInteger(counters[key])&&counters[key]>=0?counters[key]:0;
 for(const row of records){const number=row.displayNumber;if(typeof number!=='string'||!number.startsWith(`${key}-`))continue;const part=number.slice(key.length+1);if(!/^\d{4,}$/.test(part)||!Number.isSafeInteger(Number(part)))throw new Error('저장된 예약번호를 확인해 주세요.');last=Math.max(last,Number(part));}
 if(!Number.isSafeInteger(last+1))throw new Error('예약번호를 발급할 수 없습니다.');
 return {number:`${key}-${String(last+1).padStart(4,'0')}`,counters:{...counters,[key]:last+1}};
}
