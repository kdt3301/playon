// 프로그램 규칙: 입력 검사, 수업 회차 계산, 모집 상태 계산
// 프론트 client/src/Utils/programs.js (validateProgram, programSessions) 와 같은 규칙입니다.

export const WEEKDAY_NAMES = ['일', '월', '화', '수', '목', '금', '토']; // 0=일 ~ 6=토 (JS getDay 기준, DB와 동일)
const DAY_MS = 86400000;
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

const koreaDateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
const koreaMinuteFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export const koreaToday = (now = new Date()) => koreaDateFormat.format(now);
// Date → 한국 시간 'YYYY-MM-DDTHH:mm' (프론트 datetime-local 입력 형식)
export const toKoreaMinute = date => (date instanceof Date ? koreaMinuteFormat.format(date).replace(' ', 'T') : null);

export function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

// '2026-12-01T09:00' (한국 시간) 또는 '2026-12-01T09:00:00+09:00' / 'Z' (오프셋 포함) → Date
export function parseKoreaDateTime(value) {
  if (typeof value !== 'string') return null;
  const local = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(value);
  if (local) return validDate(local[1]) && CLOCK.test(local[2]) ? new Date(`${local[1]}T${local[2]}:00+09:00`) : null;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(value)) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
}

// 운영 기간과 수업 요일로 첫 수업일·다음 수업일·전체 회차 수 계산
export function programSessions({ startDate, endDate, weekdays, startTime }, now = new Date()) {
  const empty = { firstSessionDate: null, nextSessionDate: null, sessionCount: 0 };
  if (!validDate(startDate) || !validDate(endDate) || startDate > endDate || !Array.isArray(weekdays) || !weekdays.length) return empty;
  const days = [...new Set(weekdays)];
  if (days.some(day => !Number.isInteger(day) || day < 0 || day > 6)) return empty;
  const start = Date.parse(startDate);
  const end = Date.parse(endDate);
  const firstFrom = from => {
    const base = Math.max(start, from);
    const weekday = new Date(base).getUTCDay();
    const candidate = base + Math.min(...days.map(day => (day - weekday + 7) % 7)) * DAY_MS;
    return candidate <= end ? new Date(candidate).toISOString().slice(0, 10) : null;
  };
  const startWeekday = new Date(start).getUTCDay();
  const sessionCount = days.reduce((count, day) => {
    const first = start + ((day - startWeekday + 7) % 7) * DAY_MS;
    return count + (first > end ? 0 : Math.floor((end - first) / (7 * DAY_MS)) + 1);
  }, 0);
  let nextSessionDate = firstFrom(Date.parse(koreaToday(now)));
  // 오늘 수업이 이미 시작했으면 그다음 회차
  if (nextSessionDate && startTime && new Date(`${nextSessionDate}T${startTime}:00+09:00`).getTime() < now.getTime()) {
    nextSessionDate = firstFrom(Date.parse(nextSessionDate) + DAY_MS);
  }
  return { firstSessionDate: firstFrom(start), nextSessionDate, sessionCount };
}

const isInt = (value, min) => value !== '' && value !== null && Number.isSafeInteger(Number(value)) && Number(value) >= min;
const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max + 1) : '');

// 등록·수정 입력 검사. partial=true 이면 보낸 항목만 바꾸는 수정(나머지는 current 값 사용)
export function validateProgram(body, current = null) {
  const input = body && typeof body === 'object' ? body : {};
  const pick = (key, fallback) => (key in input ? input[key] : fallback);
  const values = {
    name: text(pick('name', current?.name), 150),
    sport: text(pick('sport', current?.sport), 100),
    description: text(pick('description', current?.description), 10000),
    fee: pick('fee', current?.fee),
    capacity: pick('capacity', current?.capacity),
    startDate: pick('startDate', current?.startDate),
    endDate: pick('endDate', current?.endDate),
    weekdays: pick('weekdays', current?.weekdays),
    startTime: pick('startTime', current?.startTime),
    endTime: pick('endTime', current?.endTime),
    applicationStart: pick('applicationStart', current?.applicationStart),
    applicationEnd: pick('applicationEnd', current?.applicationEnd),
    applicationType: pick('applicationType', current?.applicationType ?? 'direct'),
    managementStatus: pick('managementStatus', current?.managementStatus ?? 'ACTIVE'),
  };
  const errors = {};
  if (!['direct', 'consultation'].includes(values.applicationType)) errors.applicationType = '신청 방식을 선택해 주세요.';
  if (values.managementStatus === 'INACTIVE') errors.managementStatus = '비공개 전환은 관리자 승인 요청으로 처리됩니다.';
  else if (!['ACTIVE', 'PAUSED'].includes(values.managementStatus)) errors.managementStatus = '모집 상태를 선택해 주세요.';
  for (const [key, label] of Object.entries({ name: '프로그램명', sport: '운동 종목', description: '프로그램 소개' })) {
    if (!values[key]) errors[key] = `${label} 항목을 입력해 주세요.`;
  }
  if (values.name.length > 150) errors.name = '프로그램명은 150자 이내로 입력해 주세요.';
  if (!isInt(values.fee, 0) || Number(values.fee) > 100000000) errors.fee = '수강료를 올바른 정수로 입력해 주세요.';
  if (!isInt(values.capacity, 1) || Number(values.capacity) > 100000) errors.capacity = '모집 정원을 올바른 정수로 입력해 주세요.';
  if (!validDate(values.startDate)) errors.startDate = '시작 날짜를 선택해 주세요.';
  if (!validDate(values.endDate) || values.endDate < values.startDate) errors.endDate = '종료 날짜는 시작 날짜 이후로 선택해 주세요.';
  if (!Array.isArray(values.weekdays) || !values.weekdays.length || values.weekdays.some(day => !Number.isInteger(day) || day < 0 || day > 6)) {
    errors.weekdays = '수업 요일을 하나 이상 선택해 주세요.';
  } else {
    values.weekdays = [...new Set(values.weekdays)].sort((a, b) => a - b);
  }
  if (!errors.startDate && !errors.endDate && !errors.weekdays && !programSessions(values).sessionCount) {
    errors.sessions = '운영 기간 안에 선택한 요일의 수업이 없습니다. 기간 또는 수업 요일을 확인해 주세요.';
  }
  if (!CLOCK.test(values.startTime || '')) errors.startTime = '시작 시간을 선택해 주세요.';
  if (!CLOCK.test(values.endTime || '') || values.endTime <= values.startTime) errors.endTime = '종료 시간은 시작 시간보다 늦어야 합니다.';
  const from = parseKoreaDateTime(values.applicationStart);
  const to = parseKoreaDateTime(values.applicationEnd);
  if (!from) errors.applicationStart = '신청 시작 일시를 선택해 주세요.';
  if (!to || (from && to < from)) errors.applicationEnd = '신청 마감은 시작 일시 이후로 선택해 주세요.';
  else if (validDate(values.endDate) && koreaToday(to) > values.endDate) errors.applicationEnd = '수업 운영 기간이 끝난 뒤에는 모집할 수 없습니다.';
  values.applicationStartAt = from;
  values.applicationEndAt = to;
  values.fee = Number(values.fee);
  values.capacity = Number(values.capacity);
  return { values, errors };
}

// 신청자가 있을 때 확인이 필요한 변경 항목 (프론트 Utils/programChanges.js 와 같은 항목)
const CHANGE_LABELS = { startDate: '운영 시작일', endDate: '운영 종료일', weekdays: '수업 요일', startTime: '수업 시작', endTime: '수업 종료', capacity: '정원', fee: '수강료' };
export function programChanges(before, after) {
  return Object.entries(CHANGE_LABELS).flatMap(([key, label]) => {
    const a = key === 'weekdays' ? [...before[key]].sort().join(',') : String(before[key]);
    const b = key === 'weekdays' ? [...after[key]].sort().join(',') : String(after[key]);
    return a === b ? [] : [{ field: key, label, before: a, after: b }];
  });
}

// 모집 상태 (프론트 programStoreCore view() 와 같은 순서로 판단)
export function applicationStatus(program, now = new Date()) {
  const sessions = programSessions(program, now);
  if (!program.publicVisible) return { ...sessions, applicationStatus: '비공개' };
  if (program.managementStatus === 'PAUSED') return { ...sessions, applicationStatus: '모집 중단' };
  if (!sessions.sessionCount) return { ...sessions, applicationStatus: '일정 확인 필요' };
  if (koreaToday(now) > program.endDate) return { ...sessions, applicationStatus: '운영 종료' };
  if (now < program.applicationStartAt) return { ...sessions, applicationStatus: '모집 예정' };
  if (now > program.applicationEndAt) return { ...sessions, applicationStatus: '모집 마감' };
  if (program.applicantCount >= program.capacity) return { ...sessions, applicationStatus: '정원 마감' };
  return { ...sessions, applicationStatus: '신청 가능' };
}

export const scheduleText = p => `운영 기간 ${p.startDate} ~ ${p.endDate} · ${p.weekdays.map(day => WEEKDAY_NAMES[day]).join('·')} ${p.startTime} ~ ${p.endTime}`;
