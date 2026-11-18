import { programStore } from './programState.js';
import { createScheduleCache } from './scheduleCache.js';
import { centerApplicationStore } from './centerApplicationApi.js';
import { notConnected } from './apiConnection.js';
export const scheduleCache=createScheduleCache({getEvents:(...args)=>programStore.getSchedule(...args),getRevision:programStore.getSnapshot,getCenterRevision:centerApplicationStore.getSnapshot});
export const getScheduleMonth=async({centerId,month,type})=>import.meta.env.DEV?scheduleCache.month(centerId,month,type):notConnected();
export const getScheduleDay=async({centerId,date,type})=>import.meta.env.DEV?scheduleCache.day(centerId,date,type):notConnected();
// TODO: 실제 센터 일정 API는 회원/예약 식별자를 공개 응답에서 제외하고 운영자 조회를 분리합니다.
