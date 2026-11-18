import { validDate,koreaToday,koreaTimestamp } from './programs.js';
import { validateCenterImage } from './centerApplications.js';
export const emptyFacility={location:'',maxCapacity:'',managementStatus:'ACTIVE',name:'',centerId:'',type:'',description:'',hourlyFee:'',weekdays:[],openTime:'09:00',closeTime:'21:00',slotMinutes:'60',rules:''};
export const minutes=value=>typeof value==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(value)?Number(value.slice(0,2))*60+Number(value.slice(3)):value==='24:00'?1440:NaN;
export const timeLabel=value=>`${String(Math.floor(value/60)).padStart(2,'0')}:${String(value%60).padStart(2,'0')}`;
export const dateWeekday=date=>new Date(`${date}T00:00:00Z`).getUTCDay();
export const overlaps=(a,b,c,d)=>a<d&&c<b;
export const facilityReservationStatus=row=>['예약 취소','취소 완료','CANCELLED','CANCELED'].includes(row.status?.replace(/\s*\(예시\)$/,''))||row.reservationStatus==='CANCELLED'?'CANCELLED':row.status?.startsWith('예약 대기')||row.status==='PENDING'||row.reservationStatus==='PENDING'?'PENDING':row.status?.startsWith('예약 확정')||row.status==='CONFIRMED'||row.reservationStatus==='CONFIRMED'?'CONFIRMED':null;
export const normalizeFacilityReservation=row=>{const code=facilityReservationStatus(row);return{...row,...(/\(예시\)$/.test(row.status||'')?{isLegacyFixture:true}:{}),reservationStatus:code,status:code==='CANCELLED'?'예약 취소':row.status==='CONFIRMED'?'예약 확정':row.status==='PENDING'?'예약 대기':row.status};};
function centerRanges(center,date){
 const weekend=[0,6].includes(dateWeekday(date)),text=((weekend?center?.weekendHours:center?.weekdayHours)||center?.operatingHours||'').trim();if(!text)return null;
 const ranges=[];let recognized=false;
 for(const segment of text.split(/\s*(?:\/|,|;|\n)\s*/)){
  const label=/^(평일|주말|매일|공휴일)\s*/.exec(segment)?.[1];if(label==='공휴일')continue;
  if(label==='평일'&&weekend||label==='주말'&&!weekend){recognized=true;continue;}
  const value=segment.replace(/^(평일|주말|매일)\s*/,'');if(value==='휴무'){recognized=true;continue;}
  const match=/^(\d{1,2}:\d{2})\s*[~～\-–—]\s*(익일\s*)?(\d{1,2}:\d{2})$/.exec(value);if(!match)return null;
  const start=minutes(match[1].padStart(5,'0')),end=minutes(match[3].padStart(5,'0'));if(!Number.isFinite(start)||!Number.isFinite(end))return null;
  recognized=true;ranges.push({start,end,overnight:Boolean(match[2])});
 }
 return recognized?ranges:null;
}
export function centerAllows(center,date,start,end){
 const current=centerRanges(center,date);if(current===null)return true;
 const previous=new Date(`${date}T00:00:00Z`);previous.setUTCDate(previous.getUTCDate()-1);
 const early=(centerRanges(center,previous.toISOString().slice(0,10))||[]).filter(row=>row.overnight).map(row=>({start:0,end:row.end}));
 const intervals=[...current.map(row=>({start:row.start,end:row.overnight?1440:row.end})),...early];
 return intervals.some(row=>start>=row.start&&end<=row.end);
}
export function validateFacility(values,file,previous=null,imageAction='keep'){
 const errors={};if(values.maxCapacity!=null&&values.maxCapacity!==''&&(!Number.isSafeInteger(Number(values.maxCapacity))||Number(values.maxCapacity)<1))errors.maxCapacity='최대 인원은 1 이상의 정수로 입력해 주세요.';if(values.managementStatus!==undefined&&!['ACTIVE','PAUSED','INACTIVE'].includes(values.managementStatus))errors.managementStatus='시설 운영 상태를 선택해 주세요.';for(const [key,label] of Object.entries({name:'시설명',centerId:'소속 센터',type:'시설 유형',description:'시설 설명',rules:'시설 이용 안내사항'}))if(!values[key]?.trim())errors[key]=`${label}을 입력해 주세요.`;
 if(values.hourlyFee==null||values.hourlyFee===''||!Number.isSafeInteger(Number(values.hourlyFee))||Number(values.hourlyFee)<0)errors.hourlyFee='시간당 이용료를 0 이상의 정수로 입력해 주세요.';
 if(!Array.isArray(values.weekdays)||!values.weekdays.length||values.weekdays.some(day=>!Number.isInteger(day)||day<0||day>6))errors.weekdays='운영 요일을 선택해 주세요.';
 const start=minutes(values.openTime),end=minutes(values.closeTime);if(!Number.isFinite(start)||start>=1440)errors.openTime='올바른 시작 시간을 선택해 주세요.';
 if(!Number.isFinite(end)||end<=start)errors.closeTime='종료 시간은 시작 시간보다 늦어야 합니다.';
 if(![30,60,120].includes(Number(values.slotMinutes)))errors.slotMinutes='예약 시간 단위를 선택해 주세요.';
 if(Number.isFinite(end-start)&&end-start<Number(values.slotMinutes))errors.slotMinutes='운영 시간보다 작은 예약 단위를 선택해 주세요.';
 if(file){const error=validateCenterImage(file);if(error)errors.image=error;}else if(imageAction!=='keep'||!previous)errors.image='대표 이미지를 선택해 주세요.';
 return errors;
}
export function bookingErrors(facility,draft,{center,reservations=[],blocks=[],excludeId=null,now=new Date()}={}){
 const errors={},start=minutes(draft.startTime),end=minutes(draft.endTime),open=minutes(facility.openTime),close=minutes(facility.closeTime),unit=Number(facility.slotMinutes);
 if(!validDate(draft.date)||draft.date<koreaToday(now))errors.date='오늘 이후의 유효한 날짜를 선택해 주세요.';
 else if(!facility.weekdays.includes(dateWeekday(draft.date)))errors.date='시설 운영 요일이 아닙니다.';
 if(!Number.isFinite(start)||start<open||start>=close||(start-open)%unit!==0)errors.startTime='운영 시간과 예약 단위에 맞는 시작 시간을 선택해 주세요.';
 if(!Number.isFinite(end)||end<=start||end>close||(end-open)%unit!==0)errors.endTime='올바른 종료 시간을 선택해 주세요.';
 if(Object.keys(errors).length)return errors;
 if(koreaTimestamp(`${draft.date}T${draft.startTime}`)<=now.getTime())errors.startTime='이미 지난 시간에는 예약할 수 없습니다.';
 if(!centerAllows(center,draft.date,start,end))errors.availability='센터 운영 시간 밖이거나 센터 휴무일입니다.';
 if(['임시 휴관','운영 준비 중'].includes(center?.status))errors.availability='현재 센터 운영 상태에서는 예약할 수 없습니다.';
 if(blocks.some(row=>row.facilityId===facility.id&&row.date===draft.date&&overlaps(start,end,minutes(row.startTime),minutes(row.endTime))))errors.availability='운영자가 차단한 시간대입니다.';
 if(reservations.some(row=>row.id!==excludeId&&row.facilityId===facility.id&&row.date===draft.date&&['CONFIRMED','PENDING'].includes(facilityReservationStatus(row))&&overlaps(start,end,minutes(row.time.split(' ~ ')[0]),minutes(row.time.split(' ~ ')[1]))))errors.availability='이미 예약된 시간과 겹칩니다.';
 return errors;
}
export function facilitySlots(facility,date,context){
 if(!validDate(date)||!facility.weekdays.includes(dateWeekday(date)))return [];
 const slots=[],unit=Number(facility.slotMinutes);if(![30,60,120].includes(unit))return [];
 for(let start=minutes(facility.openTime);start+unit<=minutes(facility.closeTime);start+=unit){const draft={date,startTime:timeLabel(start),endTime:timeLabel(start+unit)},errors=bookingErrors(facility,draft,context),reason=Object.values(errors)[0]||'예약 가능';
  const reasonCode=!Object.keys(errors).length?'AVAILABLE':reason.includes('지난 시간')||reason.includes('오늘 이후')?'PAST':reason.includes('차단')?'BLOCKED':reason.includes('예약된')?'BOOKED':reason.includes('센터 운영 상태')?'CENTER_CLOSED':'OUTSIDE_HOURS';
  const label={AVAILABLE:'예약 가능',PAST:'지난 시간',BLOCKED:'운영자 차단',BOOKED:'예약 완료',CENTER_CLOSED:'센터 운영 중단',OUTSIDE_HOURS:'운영 시간 외'}[reasonCode];
  slots.push({startTime:draft.startTime,endTime:draft.endTime,available:Object.keys(errors).length===0,reason,reasonCode,label});}
 return slots;
}
