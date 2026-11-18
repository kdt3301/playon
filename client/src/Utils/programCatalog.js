import { comparePopular,koreaTimestamp } from './programs.js';
const byId=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
export function selectPrograms(programs,{search='',sport='',centerId='',sort='popular'}={},now=Date.now()) {
 const tokens=search.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
 const rows=programs.filter(program=>{
  const text=`${program.name} ${program.centerName} ${program.sport}`.toLocaleLowerCase(),compact=text.replace(/\s+/g,'');
  return(!sport||program.sport===sport)&&(!centerId||program.centerId===centerId)&&tokens.every(token=>text.includes(token)||compact.includes(token));
 });
 const deadline=program=>{const time=koreaTimestamp(program.applicationEnd);return Number.isFinite(time)&&time>=now?time:Infinity;};
 return rows.sort((a,b)=>sort==='newest'?(b.createdAt||'').localeCompare(a.createdAt||'')||byId(a,b):sort==='deadline'?deadline(a)-deadline(b)||byId(a,b):sort==='fee'?Number(a.fee)-Number(b.fee)||byId(a,b):comparePopular(a,b));
}
export const programStatusLabel=program=>program.canApply?'모집 중':program.applicationStatus==='신청 가능'?'모집 중':program.applicationStatus||'모집 마감';
