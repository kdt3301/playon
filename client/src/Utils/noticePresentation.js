export function formatKoreanDate(value) {
 if(!value)return '작성일 확인 중';
 const date=new Date(value);if(Number.isNaN(date.getTime()))return '작성일 확인 중';
 const parts=Object.fromEntries(new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date).map(part=>[part.type,part.value]));
 return `${parts.year}.${parts.month}.${parts.day} ${parts.hour}:${parts.minute}`;
}
export const noticeNumber=notice=>Number.isSafeInteger(notice.displayNumber)&&notice.displayNumber>0?notice.displayNumber:'—';
