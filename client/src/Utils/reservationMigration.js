import { nextReservationNumber,validReservationNumber } from './reservationNumbers.js';
import { validDate,koreaToday } from './programs.js';
function createdDay(row,kind){
 const raw=kind==='S'?row.createdAt:row.appliedAt||row.createdAt;
 if(typeof raw!=='string')return null;
 if(validDate(raw))return raw;
 if(!/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(raw)||!validDate(raw.slice(0,10))||!Number.isFinite(Date.parse(raw)))return null;
 return koreaToday(new Date(raw));
}
// 날짜는 생성 시각에서만 읽습니다. 시설 이용 날짜/현재 날짜를 생성 날짜로 대신 쓰지 않습니다.
export function migrateReservationNumbers({enrollments,facilities,consultations,numberCounters={}}){
 const collections={C:enrollments,F:facilities,S:consultations},all=Object.values(collections).flat(),used=new Set();
 for(const row of all)if(validReservationNumber(row.displayNumber)){if(used.has(row.displayNumber))throw new Error('중복된 예약번호가 있어 번호 변환을 중단했습니다.');used.add(row.displayNumber);}
 let counters={...numberCounters};const replacements=new Map();
 for(const [kind,rows] of Object.entries(collections))for(const row of [...rows].sort((a,b)=>(createdDay(a,kind)||'').localeCompare(createdDay(b,kind)||'')||a.id.localeCompare(b.id))){
  if(validReservationNumber(row.displayNumber))continue;
  const day=createdDay(row,kind);let number;
  if(day){const next=nextReservationNumber(kind,new Date(`${day}T12:00:00+09:00`),counters,[...all,...replacements.values()]);number=next.number;counters=next.counters;}
  else{const key=`${kind}-L`;let last=Number.isSafeInteger(counters[key])&&counters[key]>=0?counters[key]:0;for(const item of [...all,...replacements.values()])if(item.displayNumber?.startsWith(`${key}-`))last=Math.max(last,Number(item.displayNumber.slice(key.length+1))||0);if(!Number.isSafeInteger(last+1))throw new Error('예약번호 범위를 확인해 주세요.');number=`${key}-${String(last+1).padStart(4,'0')}`;counters[key]=last+1;}
  replacements.set(row,{...row,...(row.displayNumber?{previousDisplayNumber:row.displayNumber}:{}),displayNumber:number});
 }
 return{changed:replacements.size>0,numberCounters:counters,...Object.fromEntries([['enrollments',enrollments],['facilities',facilities],['consultations',consultations]].map(([key,rows])=>[key,rows.map(row=>replacements.get(row)||row)]))};
}
