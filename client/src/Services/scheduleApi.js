import { MOCK_MODE, api } from './apiClient.js';
import { programStore } from './programState.js';
import { createScheduleCache } from './scheduleCache.js';
import { centerApplicationStore } from './centerApplicationApi.js';
import { monthCells, summarizeMonth } from '../Utils/schedules.js';
import { isProgramSessionOn, validDate } from '../Utils/programs.js';
import { dateWeekday } from '../Utils/facilities.js';
export const scheduleCache=createScheduleCache({getEvents:(...args)=>programStore.getSchedule(...args),getRevision:programStore.getSnapshot,getCenterRevision:centerApplicationStore.getSnapshot});

// ── 서버 모드 (5-2) ──────────────────────────────────────────────
// 센터의 공개 프로그램·시설을 받아 기존 Mock(programStore.getSchedule)과 같은 모양의 일정 이벤트를 만듭니다.
// 공개 응답만 사용하므로 회원·예약 식별자는 포함되지 않습니다.
async function centerContent(centerId, signal) {
  const [programs, facilities] = await Promise.all([
    api.get('/programs', { signal, query: { centerId, size: 100, registeredOnly: true } }),
    api.get('/facilities', { signal, query: { centerId, size: 100, registeredOnly: true } }),
  ]);
  return { programs: programs.items, facilities: facilities.items };
}
function eventsOn({ programs, facilities, slots }, date, type) {
  if (!validDate(date)) return [];
  const events = [];
  if (type !== 'facility') for (const program of programs.filter(row => isProgramSessionOn(row, date))) events.push({ kind: 'program', id: program.id, title: program.name, centerName: program.centerName, date, startTime: program.startTime, endTime: program.endTime, status: program.applicationStatus, href: `#/programs/${encodeURIComponent(program.id)}` });
  if (type !== 'program') for (const facility of facilities.filter(row => row.weekdays.includes(dateWeekday(date)))) events.push({ kind: 'facility', id: facility.id, title: facility.name, centerName: facility.centerName, date, slots: slots(facility.id, date), href: `#/facilities/${encodeURIComponent(facility.id)}` });
  return events;
}
// 월 달력: 시설마다 기간 시간칸 API 한 번 (GET /facilities/:id/slots-range, 6주)
async function serverMonth({ centerId, month, type = 'all', signal }) {
  if (!centerId) return summarizeMonth(month, () => []);
  const cells = monthCells(month);
  const content = await centerContent(centerId, signal);
  const ranges = type === 'program' || !cells.length ? [] : await Promise.all(content.facilities.map(f => api.get(`/facilities/${encodeURIComponent(f.id)}/slots-range`, { signal, query: { from: cells[0].date, to: cells[cells.length - 1].date } })));
  const byFacility = new Map(ranges.map(r => [r.facilityId, r.days]));
  return summarizeMonth(month, date => eventsOn({ ...content, slots: (id, day) => byFacility.get(id)?.[day] || [] }, date, type));
}
// 하루 상세: 시설마다 그날 시간칸 (GET /facilities/:id/slots)
async function serverDay({ centerId, date, type = 'all', signal }) {
  if (!centerId || !validDate(date)) return [];
  const content = await centerContent(centerId, signal);
  const open = content.facilities.filter(row => row.weekdays.includes(dateWeekday(date)));
  const daySlots = type === 'program' ? [] : await Promise.all(open.map(f => api.get(`/facilities/${encodeURIComponent(f.id)}/slots`, { signal, query: { date } })));
  const byFacility = new Map(daySlots.map(r => [r.facilityId, r.slots]));
  return eventsOn({ ...content, slots: id => byFacility.get(id) || [] }, date, type);
}

export const getScheduleMonth=async({centerId,month,type,signal})=>MOCK_MODE?scheduleCache.month(centerId,month,type):serverMonth({centerId,month,type,signal});
export const getScheduleDay=async({centerId,date,type,signal})=>MOCK_MODE?scheduleCache.day(centerId,date,type):serverDay({centerId,date,type,signal});
