import { koreaToday, validDate } from '../programs/rules.js';

// 시설 규칙: 입력 검사, 예약 가능 시간 계산, 겹침 검사, 변경·취소 정책
// 프론트 client/src/Utils/facilities.js (validateFacility, bookingErrors, facilitySlots) 와 같은 규칙입니다.

export const SLOT_UNITS = [30, 60, 120];
export const CHANGE_CUTOFF_MINUTES = 60; // 정책: 이용 시작 1시간 전까지 변경·취소 가능

// 'HH:mm' → 분 (종료 시간은 '24:00'도 허용)
export const minutes = value => (typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
  ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3))
  : value === '24:00' ? 1440 : NaN);
export const timeLabel = value => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
export const dateWeekday = date => new Date(`${date}T00:00:00Z`).getUTCDay(); // 0=일 ~ 6=토
// 반열린 구간 [a, b) 와 [c, d) 가 겹치는지: 10:00~11:00 과 11:00~12:00 은 겹치지 않음
export const overlaps = (a, b, c, d) => a < d && c < b;
// DB TIME('09:00:00') → '09:00'
export const clock = value => (value === null || value === undefined ? null : String(value).slice(0, 5));
// 한국 시간 날짜 + 'HH:mm' → Date ('24:00' 은 다음 날 00:00)
export const koreaInstant = (date, time) => new Date(new Date(`${date}T00:00:00+09:00`).getTime() + minutes(time) * 60000);

// ── 센터 운영 시간 문구 해석 (예: "평일 06:00 ~ 22:00 / 주말 08:00 ~ 20:00") ──
// 해석할 수 없는 문구(예: "운영 시간 확인 예정")면 null → 센터 시간으로는 막지 않음 (프론트와 같음)
function centerRanges(center, date) {
  const weekend = [0, 6].includes(dateWeekday(date));
  const text = ((weekend ? center?.weekendHours : center?.weekdayHours) || center?.operatingHours || '').trim();
  if (!text) return null;
  const ranges = [];
  let recognized = false;
  for (const segment of text.split(/\s*(?:\/|,|;|\n)\s*/)) {
    const label = /^(평일|주말|매일|공휴일)\s*/.exec(segment)?.[1];
    if (label === '공휴일') continue;
    if ((label === '평일' && weekend) || (label === '주말' && !weekend)) { recognized = true; continue; }
    const value = segment.replace(/^(평일|주말|매일)\s*/, '');
    if (value === '휴무') { recognized = true; continue; }
    const match = /^(\d{1,2}:\d{2})\s*[~～\-–—]\s*(익일\s*)?(\d{1,2}:\d{2})$/.exec(value);
    if (!match) return null;
    const start = minutes(match[1].padStart(5, '0'));
    const end = minutes(match[3].padStart(5, '0'));
    if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
    recognized = true;
    ranges.push({ start, end, overnight: Boolean(match[2]) });
  }
  return recognized ? ranges : null;
}

export function centerAllows(center, date, start, end) {
  const current = centerRanges(center, date);
  if (current === null) return true;
  const previous = new Date(`${date}T00:00:00Z`);
  previous.setUTCDate(previous.getUTCDate() - 1);
  // 전날 "22:00 ~ 익일 02:00" 처럼 자정을 넘긴 운영 시간은 오늘 새벽에도 적용
  const early = (centerRanges(center, previous.toISOString().slice(0, 10)) || []).filter(row => row.overnight).map(row => ({ start: 0, end: row.end }));
  const intervals = [...current.map(row => ({ start: row.start, end: row.overnight ? 1440 : row.end })), ...early];
  return intervals.some(row => start >= row.start && end <= row.end);
}

// ── 시설 등록·수정 입력 검사 ──────────────────────────────────────
// current 가 있으면(수정) 보내지 않은 항목은 기존 값을 사용합니다.
export function validateFacility(body, current = null) {
  const input = body && typeof body === 'object' ? body : {};
  const pick = key => (input[key] !== undefined ? input[key] : current?.[key]);
  const errors = {};
  const text = key => (typeof pick(key) === 'string' ? pick(key).trim() : '');

  const values = {
    name: text('name'), type: text('type'), description: text('description'), rules: text('rules'), location: text('location'),
    maxCapacity: pick('maxCapacity'), hourlyFee: pick('hourlyFee'), weekdays: pick('weekdays'),
    openTime: pick('openTime'), closeTime: pick('closeTime'), slotMinutes: Number(pick('slotMinutes')),
    managementStatus: pick('managementStatus') ?? 'ACTIVE',
  };
  for (const [key, label] of Object.entries({ name: '시설명', type: '시설 유형', description: '시설 설명', rules: '시설 이용 안내사항' })) {
    if (!values[key]) errors[key] = `${label}을 입력해 주세요.`;
  }
  if (values.name.length > 150) errors.name = '시설명은 150자 이하로 입력해 주세요.';
  if (values.type.length > 100) errors.type = '시설 유형은 100자 이하로 입력해 주세요.';
  if (values.location.length > 200) errors.location = '위치는 200자 이하로 입력해 주세요.';

  if (values.maxCapacity === '' || values.maxCapacity === undefined) values.maxCapacity = null;
  if (values.maxCapacity !== null && (!Number.isSafeInteger(Number(values.maxCapacity)) || Number(values.maxCapacity) < 1)) errors.maxCapacity = '최대 인원은 1 이상의 정수로 입력해 주세요.';
  else if (values.maxCapacity !== null) values.maxCapacity = Number(values.maxCapacity);

  if (values.hourlyFee === null || values.hourlyFee === undefined || values.hourlyFee === '' || !Number.isSafeInteger(Number(values.hourlyFee)) || Number(values.hourlyFee) < 0) errors.hourlyFee = '시간당 이용료를 0 이상의 정수로 입력해 주세요.';
  else values.hourlyFee = Number(values.hourlyFee);

  if (!Array.isArray(values.weekdays) || !values.weekdays.length || values.weekdays.some(day => !Number.isInteger(day) || day < 0 || day > 6)) errors.weekdays = '운영 요일을 선택해 주세요.';
  else values.weekdays = [...new Set(values.weekdays)].sort((a, b) => a - b);

  const start = minutes(values.openTime);
  const end = minutes(values.closeTime);
  if (!Number.isFinite(start) || start >= 1440) errors.openTime = '올바른 시작 시간을 선택해 주세요.';
  if (!Number.isFinite(end) || end <= start) errors.closeTime = '종료 시간은 시작 시간보다 늦어야 합니다.';
  if (!SLOT_UNITS.includes(values.slotMinutes)) errors.slotMinutes = '예약 시간 단위를 선택해 주세요.';
  else if (Number.isFinite(end - start) && end - start < values.slotMinutes) errors.slotMinutes = '운영 시간보다 작은 예약 단위를 선택해 주세요.';

  if (values.managementStatus === 'INACTIVE') errors.managementStatus = '비공개 전환은 관리자 승인 요청으로 진행해 주세요.';
  else if (!['ACTIVE', 'PAUSED'].includes(values.managementStatus)) errors.managementStatus = '시설 운영 상태를 선택해 주세요.';
  return { values, errors };
}

// ── 예약 가능 여부 검사 ───────────────────────────────────────────
// facility: { id, weekdays, openTime, closeTime, slotMinutes }
// context : { center: { weekdayHours, weekendHours, operatingHours, businessStatus }, reservations: [{id,date,startTime,endTime}], blocks: [...], excludeId, now }
// 결과    : { errors: {필드: 메시지}, code: AVAILABLE | INVALID | PAST | OUTSIDE_HOURS | CENTER_CLOSED | BLOCKED | BOOKED }
export function bookingCheck(facility, draft, { center, reservations = [], blocks = [], excludeId = null, now = new Date() } = {}) {
  const errors = {};
  const start = minutes(draft?.startTime);
  const end = minutes(draft?.endTime);
  const open = minutes(facility.openTime);
  const close = minutes(facility.closeTime);
  const unit = Number(facility.slotMinutes);

  if (!validDate(draft?.date) || draft.date < koreaToday(now)) errors.date = '오늘 이후의 유효한 날짜를 선택해 주세요.';
  else if (!facility.weekdays.includes(dateWeekday(draft.date))) errors.date = '시설 운영 요일이 아닙니다.';
  if (!Number.isFinite(start) || start < open || start >= close || (start - open) % unit !== 0) errors.startTime = '운영 시간과 예약 단위에 맞는 시작 시간을 선택해 주세요.';
  if (!Number.isFinite(end) || end <= start || end > close || (end - open) % unit !== 0) errors.endTime = '올바른 종료 시간을 선택해 주세요.';
  if (Object.keys(errors).length) {
    const code = errors.date?.includes('오늘 이후') ? 'PAST' : errors.date ? 'OUTSIDE_HOURS' : 'INVALID';
    return { errors, code };
  }
  if (koreaInstant(draft.date, draft.startTime).getTime() <= now.getTime()) return { errors: { startTime: '이미 지난 시간에는 예약할 수 없습니다.' }, code: 'PAST' };
  if (center && center.businessStatus && center.businessStatus !== 'OPEN') return { errors: { availability: '현재 센터 운영 상태에서는 예약할 수 없습니다.' }, code: 'CENTER_CLOSED' };
  if (!centerAllows(center, draft.date, start, end)) return { errors: { availability: '센터 운영 시간 밖이거나 센터 휴무일입니다.' }, code: 'OUTSIDE_HOURS' };
  if (blocks.some(row => row.date === draft.date && overlaps(start, end, minutes(row.startTime), minutes(row.endTime)))) return { errors: { availability: '운영자가 차단한 시간대입니다.' }, code: 'BLOCKED' };
  if (reservations.some(row => row.id !== excludeId && row.date === draft.date && overlaps(start, end, minutes(row.startTime), minutes(row.endTime)))) return { errors: { availability: '이미 예약된 시간과 겹칩니다.' }, code: 'BOOKED' };
  return { errors: {}, code: 'AVAILABLE' };
}

const SLOT_LABELS = { AVAILABLE: '예약 가능', PAST: '지난 시간', BLOCKED: '운영자 차단', BOOKED: '예약 완료', CENTER_CLOSED: '센터 운영 중단', OUTSIDE_HOURS: '운영 시간 외', INVALID: '운영 시간 외' };

// 날짜 하나의 시간칸 목록 (프론트 facilitySlots 와 같은 모양)
export function facilitySlots(facility, date, context) {
  const unit = Number(facility.slotMinutes);
  if (!validDate(date) || !facility.weekdays.includes(dateWeekday(date)) || !SLOT_UNITS.includes(unit)) return [];
  const slots = [];
  for (let start = minutes(facility.openTime); start + unit <= minutes(facility.closeTime); start += unit) {
    const draft = { date, startTime: timeLabel(start), endTime: timeLabel(start + unit) };
    const { errors, code } = bookingCheck(facility, draft, context);
    const reasonCode = code === 'INVALID' ? 'OUTSIDE_HOURS' : code;
    slots.push({ startTime: draft.startTime, endTime: draft.endTime, available: code === 'AVAILABLE', reason: Object.values(errors)[0] || '예약 가능', reasonCode, label: SLOT_LABELS[reasonCode] });
  }
  return slots;
}

// 예상 이용료 = 시간당 이용료 × 이용 시간 (원 단위 반올림)
export const estimateFee = (hourlyFee, startTime, endTime) => Math.round(Number(hourlyFee) * (minutes(endTime) - minutes(startTime)) / 60);

// 회원의 변경·취소 가능 여부 (정책: 확정 예약을 이용 시작 1시간 전까지)
export function reservationPolicy(reservation, now = new Date()) {
  if (reservation.reservationStatus === 'CANCELLED') return { canEdit: false, canCancel: false, reason: '이미 취소된 예약입니다.' };
  const startAt = koreaInstant(reservation.date, reservation.startTime);
  const endAt = koreaInstant(reservation.date, reservation.endTime);
  if (now >= endAt) return { canEdit: false, canCancel: false, reason: '이용이 끝난 예약입니다.' };
  if (now > new Date(startAt.getTime() - CHANGE_CUTOFF_MINUTES * 60000)) return { canEdit: false, canCancel: false, reason: '이용 시작 1시간 전부터는 변경하거나 취소할 수 없습니다.' };
  if (reservation.reservationStatus === 'PENDING') return { canEdit: false, canCancel: true, reason: '대기 예약의 변경은 지원하지 않습니다. 취소할 수 있습니다.' };
  return { canEdit: true, canCancel: true, reason: '' };
}

// 시설 운영 조건이 바뀌어도 기존 예약이 여전히 맞는지 (요일·운영 시간·단위)
export function reservationFits(facility, reservation) {
  const start = minutes(reservation.startTime);
  const end = minutes(reservation.endTime);
  const open = minutes(facility.openTime);
  const close = minutes(facility.closeTime);
  const unit = Number(facility.slotMinutes);
  return facility.weekdays.includes(dateWeekday(reservation.date)) && start >= open && end <= close && (start - open) % unit === 0 && (end - open) % unit === 0;
}
