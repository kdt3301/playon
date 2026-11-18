export const operatingHoursHelp='예: 09:00 ~ 21:00 · 평일 09:00 ~ 21:00 / 주말 10:00 ~ 18:00 · 야간은 22:00 ~ 익일 02:00';
export function validateOperatingHours(value,{allowClosed=false}={}) {
 const message='운영시간을 09:00 ~ 21:00 형식으로 입력해 주세요. 자정 이후는 익일을 표시해 주세요.';
 if(typeof value!=='string'||!value.trim())return message;
 let openRanges=0;
 const segments=value.trim().split(/\s*(?:\/|,|;|\n)\s*/);
 for(const segment of segments){
  if(/^(?:(?:평일|주말|매일|공휴일)\s*)?휴무$/.test(segment))continue;
  const match=/^(?:(?:평일|주말|매일|공휴일)\s*)?(\d{1,2}):(\d{2})\s*[~～\-–—]\s*(익일\s*)?(\d{1,2}):(\d{2})$/.exec(segment);
  if(!match)return message;
  const [,startHour,startMinute,nextDay,endHour,endMinute]=match;
  const sh=Number(startHour),sm=Number(startMinute),eh=Number(endHour),em=Number(endMinute);
  if(sh>23||sm>59||eh>24||em>59||(eh===24&&em!==0))return message;
  const start=sh*60+sm,end=eh*60+em+(nextDay?1440:0),duration=end-start;
  if(duration<=0||duration>1440)return message;
  openRanges++;
 }
 return openRanges||allowClosed?'':message;
}
