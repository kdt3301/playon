import { validateCenterImage } from './centerApplications.js';
export const weekdayNames=['일','월','화','수','목','금','토'];
export const emptyProgram={managementStatus:'ACTIVE',applicationType:'direct',name:'',centerId:'',sport:'',description:'',fee:'',startDate:'',endDate:'',weekdays:[],startTime:'',endTime:'',capacity:'',applicationStart:'',applicationEnd:''};
const koreaDateFormatter=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'});
export const koreaToday=(now=new Date())=>koreaDateFormatter.format(now);
export function validDate(value){return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;}
export const koreaTimestamp=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)&&validDate(value.slice(0,10))&&/^([01]\d|2[0-3]):[0-5]\d$/.test(value.slice(11))?Date.parse(`${value}:00+09:00`):NaN;
const dayMilliseconds=86400000;
function sessionBasis(program){
 if(!validDate(program.startDate)||!validDate(program.endDate)||program.startDate>program.endDate||!Array.isArray(program.weekdays)||!program.weekdays.length||program.weekdays.some(day=>!Number.isInteger(day)||day<0||day>6))return null;
 return {start:Date.parse(program.startDate),end:Date.parse(program.endDate),weekdays:[...new Set(program.weekdays)]};
}
export function isProgramSessionOn(program,date){
 const basis=sessionBasis(program);
 return Boolean(basis&&validDate(date)&&date>=program.startDate&&date<=program.endDate&&basis.weekdays.includes(new Date(`${date}T00:00:00Z`).getUTCDay()));
}
// UTC는 민간 날짜 계산에만 사용하고, 다음 회차 시작 여부는 한국 시간으로 판단합니다.
export function programSessions(program,now=new Date()){
 const basis=sessionBasis(program),empty={firstSessionDate:null,nextSessionDate:null,sessionCount:0};if(!basis)return empty;
 function firstFrom(from){
  const start=Math.max(basis.start,from),weekday=new Date(start).getUTCDay();
  const candidate=start+Math.min(...basis.weekdays.map(day=>(day-weekday+7)%7))*dayMilliseconds;
  return candidate<=basis.end?new Date(candidate).toISOString().slice(0,10):null;
 }
 const firstSessionDate=firstFrom(basis.start),weekday=new Date(basis.start).getUTCDay();
 const sessionCount=basis.weekdays.reduce((count,day)=>{const first=basis.start+(day-weekday+7)%7*dayMilliseconds;return count+(first>basis.end?0:Math.floor((basis.end-first)/(7*dayMilliseconds))+1);},0);
 let nextSessionDate=firstFrom(Date.parse(koreaToday(now)));
 if(nextSessionDate&&koreaTimestamp(`${nextSessionDate}T${program.startTime}`)<now.getTime())nextSessionDate=firstFrom(Date.parse(nextSessionDate)+dayMilliseconds);
 return {firstSessionDate,nextSessionDate,sessionCount};
}
export function validateProgram(values,file,previous=null,imageAction='keep') {
 const errors={};if(values.managementStatus!==undefined&&!['ACTIVE','PAUSED','INACTIVE'].includes(values.managementStatus))errors.managementStatus='모집 상태를 선택해 주세요.';if(values.applicationType!==undefined&&!['direct','consultation'].includes(values.applicationType))errors.applicationType='신청 방식을 선택해 주세요.';for(const [key,label] of Object.entries({name:'프로그램명',centerId:'운영 센터',sport:'운동 종목',description:'프로그램 소개'}))if(!values[key]?.trim())errors[key]=`${label} 항목을 입력해 주세요.`;
 for(const [key,label] of [['fee','수강료'],['capacity','모집 정원']])if(values[key]===''||!Number.isSafeInteger(Number(values[key]))||Number(values[key])<(key==='fee'?0:1))errors[key]=`${label}을 올바른 정수로 입력해 주세요.`;
 if(!validDate(values.startDate))errors.startDate='시작 날짜를 선택해 주세요.';
 if(!validDate(values.endDate)||values.endDate<values.startDate)errors.endDate='종료 날짜는 시작 날짜 이후로 선택해 주세요.';
 if(!Array.isArray(values.weekdays)||!values.weekdays.length||values.weekdays.some(day=>!Number.isInteger(day)||day<0||day>6))errors.weekdays='수업 요일을 하나 이상 선택해 주세요.';
 if(!errors.startDate&&!errors.endDate&&!errors.weekdays&&!programSessions(values).sessionCount)errors.sessions='운영 기간 안에 선택한 요일의 수업이 없습니다. 기간 또는 수업 요일을 확인해 주세요.';
 const clock=/^([01]\d|2[0-3]):[0-5]\d$/;
 if(!clock.test(values.startTime||''))errors.startTime='시작 시간을 선택해 주세요.';
 if(!clock.test(values.endTime||'')||values.endTime<=values.startTime)errors.endTime='종료 시간은 시작 시간보다 늦어야 합니다.';
 const from=koreaTimestamp(values.applicationStart),to=koreaTimestamp(values.applicationEnd);
 if(!Number.isFinite(from))errors.applicationStart='신청 시작 일시를 선택해 주세요.';
 if(!Number.isFinite(to)||to<from)errors.applicationEnd='신청 마감은 시작 일시 이후로 선택해 주세요.';
 else if(validDate(values.endDate)&&values.applicationEnd.slice(0,10)>values.endDate)errors.applicationEnd='수업 운영 기간이 끝난 뒤에는 모집할 수 없습니다.';
 if(file){const error=validateCenterImage(file);if(error)errors.image=error;}
 else if(imageAction!=='keep'||!previous)errors.image='대표 이미지를 선택해 주세요.';
 return errors;
}
export function comparePopular(a,b){return b.applicantCount-a.applicantCount||b.lastApplicationAt.localeCompare(a.lastApplicationAt)||(a.id<b.id?-1:a.id>b.id?1:0);}
export const programSchedule=program=>`운영 기간 ${program.startDate} ~ ${program.endDate} · ${[...program.weekdays].sort().map(day=>weekdayNames[day]).join('·')} ${program.startTime} ~ ${program.endTime}`;
// 폼의 "모집 상태"(정상/중단) 초기값. 서버는 비공개 항목의 managementStatus 를 'INACTIVE' 로 주므로,
// 실제 모집 제어 값(recruitmentControl, 시설은 bookingControl)이 있으면 그것을 씁니다. 없으면(Mock) 기존 규칙.
export function editableStatus(row,controlField){
 if(row?.[controlField]==='ACTIVE'||row?.[controlField]==='PAUSED')return row[controlField];
 return row?.managementStatus==='INACTIVE'?'ACTIVE':row?.managementStatus||'ACTIVE';
}
