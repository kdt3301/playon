import { HttpError, errors } from '../errors.js';
import { DEFAULT_GEMINI_MODEL, createGeminiClient } from './geminiClient.js';

const MAX_CANDIDATE_PROGRAMS = 24;
const MAX_CANDIDATE_FACILITIES = 18;

export const DAY_CODES = Object.freeze(['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']);
export const DAY_LABELS = Object.freeze({
  SUN: '일',
  MON: '월',
  TUE: '화',
  WED: '수',
  THU: '목',
  FRI: '금',
  SAT: '토',
});
const DAY_ORDER = Object.freeze({ MON: 0, TUE: 1, WED: 2, THU: 3, FRI: 4, SAT: 5, SUN: 6 });

export const TIME_SLOTS = Object.freeze({
  ANY: { label: '시간대 무관', minMin: 0, maxMin: 24 * 60 },
  MORNING: { label: '새벽·오전 (06:00~12:00)', minMin: 6 * 60, maxMin: 12 * 60 },
  AFTERNOON: { label: '오후 (12:00~18:00)', minMin: 12 * 60, maxMin: 18 * 60 },
  EVENING: { label: '퇴근 후·저녁 (18:00~22:00)', minMin: 18 * 60, maxMin: 22 * 60 },
});

const PUBLIC_CENTER_WHERE = `c.approval_status = 'APPROVED' AND c.operation_status = 'ACTIVE' AND c.deleted_at IS NULL`;

export function toMinutes(hhmm) {
  if (typeof hhmm !== 'string') return null;
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 24 || m < 0 || m > 59) return null;
  if (h === 24 && m > 0) return null;
  return h * 60 + m;
}

export function fromMinutes(total) {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(total)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function timesOverlap(startA, endA, startB, endB) {
  const sA = typeof startA === 'number' ? startA : toMinutes(startA);
  const eA = typeof endA === 'number' ? endA : toMinutes(endA);
  const sB = typeof startB === 'number' ? startB : toMinutes(startB);
  const eB = typeof endB === 'number' ? endB : toMinutes(endB);
  if (sA === null || eA === null || sB === null || eB === null) return false;
  return sA < eB && sB < eA;
}

function normalizeDayCode(raw) {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw <= 6) {
    return DAY_CODES[raw];
  }
  const str = String(raw || '').trim().toUpperCase();
  if (DAY_CODES.includes(str)) return str;
  const krMap = { 월: 'MON', 화: 'TUE', 수: 'WED', 목: 'THU', 금: 'FRI', 토: 'SAT', 일: 'SUN' };
  if (krMap[str]) return krMap[str];
  return null;
}

export function validateTimetableRequest(body) {
  const input = body && typeof body === 'object' ? body : {};
  const fieldErrors = {};

  const prompt = typeof input.prompt === 'string' ? input.prompt.trim() : '';
  if (prompt.length > 400) {
    fieldErrors.prompt = '요청 내용은 400자 이내로 입력해 주세요.';
  }

  let preferredDays = ['MON', 'TUE', 'WED', 'THU', 'FRI'];
  if (input.preferredDays !== undefined) {
    if (!Array.isArray(input.preferredDays)) {
      fieldErrors.preferredDays = '선호 요일은 배열 형식이어야 합니다.';
    } else if (input.preferredDays.length > 0) {
      const normalized = [];
      for (const d of input.preferredDays) {
        const code = normalizeDayCode(d);
        if (!code) {
          fieldErrors.preferredDays = '유효한 요일 코드(MON~SUN)를 선택해 주세요.';
          break;
        }
        if (!normalized.includes(code)) normalized.push(code);
      }
      if (!fieldErrors.preferredDays) preferredDays = normalized;
    }
  }

  const rawSlot = typeof input.preferredTimeSlot === 'string' && input.preferredTimeSlot.trim()
    ? input.preferredTimeSlot.trim().toUpperCase()
    : 'ANY';
  const preferredTimeSlot = Object.prototype.hasOwnProperty.call(TIME_SLOTS, rawSlot) ? rawSlot : null;
  if (!preferredTimeSlot) {
    fieldErrors.preferredTimeSlot = '선호 시간대는 ANY, MORNING, AFTERNOON, EVENING 중 하나여야 합니다.';
  }

  const rawFreq = input.weeklyFrequency === undefined || input.weeklyFrequency === null || input.weeklyFrequency === ''
    ? 3
    : Number(input.weeklyFrequency);
  if (!Number.isInteger(rawFreq) || rawFreq < 1 || rawFreq > 7) {
    fieldErrors.weeklyFrequency = '주간 운동 횟수는 1~7 사이의 정수여야 합니다.';
  }

  let centerIds = [];
  if (input.centerIds !== undefined && input.centerIds !== null) {
    if (!Array.isArray(input.centerIds)) {
      fieldErrors.centerIds = '센터 목록(centerIds)은 배열이어야 합니다.';
    } else {
      centerIds = input.centerIds
        .map(id => (id === null || id === undefined ? '' : String(id).trim()))
        .filter(Boolean);
    }
  }

  if (Object.keys(fieldErrors).length) throw errors.validation(fieldErrors);
  return {
    prompt: prompt || `선호 요일·시간대에 맞춰 주 ${rawFreq}회 균형 있는 운동 시간표를 만들어 주세요.`,
    preferredDays,
    preferredTimeSlot,
    weeklyFrequency: rawFreq,
    centerIds,
  };
}

function parseWeekdaysStr(str) {
  if (!str) return [];
  return String(str)
    .split(',')
    .map(n => Number(n))
    .filter(n => Number.isInteger(n) && n >= 0 && n <= 6)
    .map(n => DAY_CODES[n]);
}

function chooseValidFacilitySlot(facility, preferredTimeSlot, requestedStart, requestedEnd) {
  const openMin = toMinutes(facility.openTime);
  const closeMin = toMinutes(facility.closeTime);
  const step = Number(facility.slotMinutes) || 60;
  if (openMin === null || closeMin === null || closeMin - openMin < step) return null;

  // 1) Gemini가 제안한 시간이 운영시간 내 유효한 슬롯이면 그대로 사용
  const reqStart = toMinutes(requestedStart);
  const reqEnd = toMinutes(requestedEnd);
  if (
    reqStart !== null
    && reqEnd !== null
    && reqStart >= openMin
    && reqEnd <= closeMin
    && reqEnd - reqStart >= 30
    && reqEnd - reqStart <= 180
  ) {
    return { startTime: fromMinutes(reqStart), endTime: fromMinutes(reqEnd) };
  }

  // 2) 아니면 선호 시간대에 맞는 유효 슬롯 자동 산출
  const slotWindow = TIME_SLOTS[preferredTimeSlot] || TIME_SLOTS.ANY;
  const preferredStart = Math.max(openMin, slotWindow.minMin);
  if (preferredStart + step <= Math.min(closeMin, slotWindow.maxMin)) {
    return { startTime: fromMinutes(preferredStart), endTime: fromMinutes(preferredStart + step) };
  }
  if (openMin + step <= closeMin) {
    return { startTime: fromMinutes(openMin), endTime: fromMinutes(openMin + step) };
  }
  return null;
}

export async function loadMemberTimetableContext(db, userId, requestedCenterIds) {
  // 1. 회원이 등록한 공개 센터 조회
  const [regCenters] = await db.query(
    `SELECT c.id, c.name, c.region, c.address, c.operating_hours
       FROM user_registered_center urc
       JOIN center c ON c.id = urc.center_id
      WHERE urc.user_id = ? AND ${PUBLIC_CENTER_WHERE}
      ORDER BY urc.created_at DESC, c.name ASC`,
    [userId],
  );

  if (!regCenters.length) {
    throw new HttpError(
      400,
      'NO_REGISTERED_CENTERS',
      "등록된 이용 센터가 없습니다. 먼저 '센터 찾기/등록'에서 이용할 센터를 1곳 이상 등록해 주세요.",
    );
  }

  let selectedCenters = regCenters;
  if (requestedCenterIds.length > 0) {
    const reqSet = new Set(requestedCenterIds);
    selectedCenters = regCenters.filter(c => reqSet.has(c.id));
    if (!selectedCenters.length) {
      throw new HttpError(
        400,
        'CENTER_NOT_REGISTERED',
        '선택한 센터 중 내가 등록한 이용 센터가 없습니다. 등록한 센터를 선택해 주세요.',
      );
    }
  }

  const centerIds = selectedCenters.map(c => c.id);
  const centerPlaceholders = centerIds.map(() => '?').join(',');

  // 2. 기존 활성 수강 신청(program_application APPLIED) 조회
  const [enrolledRows] = await db.query(
    `SELECT pa.id AS application_id, p.id AS program_id, p.center_id, c.name AS center_name,
            p.name AS program_name, p.sport, p.start_time, p.end_time,
            (SELECT GROUP_CONCAT(pw.weekday ORDER BY pw.weekday SEPARATOR ',')
               FROM program_weekday pw WHERE pw.program_id = p.id) AS weekdays
       FROM program_application pa
       JOIN program p ON p.id = pa.program_id
       JOIN center c ON c.id = p.center_id
      WHERE pa.user_id = ?
        AND pa.enrollment_status = 'APPLIED'
        AND p.deleted_at IS NULL
        AND p.end_date >= CURDATE()`,
    [userId],
  );

  // 3. 향후 14일 이내 기존 활성 시설 대관 예약(CONFIRMED/PENDING) 조회
  const [reservedRows] = await db.query(
    `SELECT fr.id AS reservation_id, f.id AS facility_id, f.center_id, c.name AS center_name,
            f.name AS facility_name, f.type AS facility_type,
            DATE_FORMAT(fr.reservation_date, '%Y-%m-%d') AS reservation_date,
            (DAYOFWEEK(fr.reservation_date) - 1) AS weekday_num,
            fr.start_time, fr.end_time
       FROM facility_reservation fr
       JOIN facility f ON f.id = fr.facility_id
       JOIN center c ON c.id = f.center_id
      WHERE fr.user_id = ?
        AND fr.reservation_status IN ('CONFIRMED', 'PENDING')
        AND fr.reservation_date >= CURDATE()
        AND fr.reservation_date <= DATE_ADD(CURDATE(), INTERVAL 13 DAY)`,
    [userId],
  );

  const enrolledProgramIds = new Set();
  const existingSchedules = [];

  for (const row of enrolledRows) {
    enrolledProgramIds.add(row.program_id);
    const days = parseWeekdaysStr(row.weekdays);
    const startTime = String(row.start_time || '').slice(0, 5);
    const endTime = String(row.end_time || '').slice(0, 5);
    for (const day of days) {
      existingSchedules.push({
        kind: 'PROGRAM',
        source: 'ENROLLED',
        id: row.program_id,
        centerId: row.center_id,
        centerName: row.center_name,
        title: row.program_name,
        sportOrType: row.sport,
        day,
        dayLabel: DAY_LABELS[day],
        startTime,
        endTime,
      });
    }
  }

  for (const row of reservedRows) {
    const day = DAY_CODES[Number(row.weekday_num)];
    if (!day) continue;
    existingSchedules.push({
      kind: 'FACILITY',
      source: 'RESERVED',
      id: row.facility_id,
      centerId: row.center_id,
      centerName: row.center_name,
      title: row.facility_name,
      sportOrType: row.facility_type,
      day,
      dayLabel: DAY_LABELS[day],
      startTime: String(row.start_time || '').slice(0, 5),
      endTime: String(row.end_time || '').slice(0, 5),
      reservationDate: row.reservation_date,
    });
  }

  // 4. 선택된 등록 센터의 모집 가능 공개 프로그램 후보 조회
  const [programRows] = await db.query(
    `SELECT p.id, p.center_id, c.name AS center_name, p.name, p.sport, p.fee,
            p.start_time, p.end_time, p.capacity, p.application_type,
            (SELECT COUNT(*) FROM program_application pa2
              WHERE pa2.program_id = p.id AND pa2.enrollment_status = 'APPLIED') AS applied_count,
            (SELECT GROUP_CONCAT(pw.weekday ORDER BY pw.weekday SEPARATOR ',')
               FROM program_weekday pw WHERE pw.program_id = p.id) AS weekdays
       FROM program p
       JOIN center c ON c.id = p.center_id
      WHERE p.center_id IN (${centerPlaceholders})
        AND p.visibility = 'PUBLIC'
        AND p.restricted = FALSE
        AND p.deleted_at IS NULL
        AND p.recruitment_control = 'ACTIVE'
        AND p.end_date >= CURDATE()
      ORDER BY p.start_time ASC, p.name ASC`,
    centerIds,
  );

  const programs = programRows
    .filter(r => !enrolledProgramIds.has(r.id) && Number(r.applied_count ?? 0) < Number(r.capacity ?? 1))
    .map(r => ({
      courseId: r.id,
      centerId: r.center_id,
      centerName: r.center_name,
      name: r.name,
      sport: r.sport,
      fee: Number(r.fee ?? 0),
      startTime: String(r.start_time || '').slice(0, 5),
      endTime: String(r.end_time || '').slice(0, 5),
      weekdays: parseWeekdaysStr(r.weekdays),
      remainingSeats: Math.max(0, Number(r.capacity ?? 0) - Number(r.applied_count ?? 0)),
    }))
    .filter(p => p.weekdays.length > 0)
    .slice(0, MAX_CANDIDATE_PROGRAMS);

  // 5. 선택된 등록 센터의 대관 가능 공개 시설 후보 조회
  const [facilityRows] = await db.query(
    `SELECT f.id, f.center_id, c.name AS center_name, f.name, f.type,
            f.open_time, f.close_time, f.slot_minutes, f.hourly_fee,
            (SELECT GROUP_CONCAT(fw.weekday ORDER BY fw.weekday SEPARATOR ',')
               FROM facility_weekday fw WHERE fw.facility_id = f.id) AS weekdays
       FROM facility f
       JOIN center c ON c.id = f.center_id
      WHERE f.center_id IN (${centerPlaceholders})
        AND f.visibility = 'PUBLIC'
        AND f.restricted = FALSE
        AND f.deleted_at IS NULL
        AND f.booking_control = 'ACTIVE'
      ORDER BY f.name ASC`,
    centerIds,
  );

  const facilities = facilityRows
    .map(r => ({
      facilityId: r.id,
      centerId: r.center_id,
      centerName: r.center_name,
      name: r.name,
      type: r.type,
      openTime: String(r.open_time || '').slice(0, 5),
      closeTime: String(r.close_time || '').slice(0, 5),
      slotMinutes: Number(r.slot_minutes ?? 60),
      hourlyFee: Number(r.hourly_fee ?? 0),
      weekdays: parseWeekdaysStr(r.weekdays),
    }))
    .filter(f => f.weekdays.length > 0)
    .slice(0, MAX_CANDIDATE_FACILITIES);

  return {
    selectedCenters,
    existingSchedules,
    programs,
    facilities,
  };
}

// ── 결정론적 환각 차단 + 시간 충돌 재검증 로직 ───────────────────────
export function validateAndFilterTimetable(rawItems, {
  programs,
  facilities,
  existingSchedules,
  preferredDays,
  preferredTimeSlot,
  weeklyFrequency,
}) {
  const programMap = new Map(programs.map(p => [p.courseId, p]));
  const facilityMap = new Map(facilities.map(f => [f.facilityId, f]));

  const accepted = [];
  let removedHallucinations = 0;
  let removedConflicts = 0;

  function hasConflictWithExisting(day, startTime, endTime) {
    return existingSchedules.some(
      ex => ex.day === day && timesOverlap(startTime, endTime, ex.startTime, ex.endTime),
    );
  }

  function hasConflictWithAccepted(day, startTime, endTime) {
    return accepted.some(
      item => item.day === day && timesOverlap(startTime, endTime, item.startTime, item.endTime),
    );
  }

  const list = Array.isArray(rawItems) ? rawItems : [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const day = normalizeDayCode(raw.day);
    if (!day) {
      removedHallucinations += 1;
      continue;
    }

    const rawKind = String(raw.kind || '').trim().toUpperCase();
    const courseId = typeof raw.courseId === 'string' && raw.courseId.trim() ? raw.courseId.trim() : null;
    const facilityId = typeof raw.facilityId === 'string' && raw.facilityId.trim() ? raw.facilityId.trim() : null;
    const reason = typeof raw.reason === 'string' && raw.reason.trim()
      ? raw.reason.trim().slice(0, 300)
      : '선호 요일과 시간대에 맞춰 배치했습니다.';

    const isProgram = rawKind === 'PROGRAM' || (courseId && !facilityId);
    const isFacility = rawKind === 'FACILITY' || (!isProgram && facilityId);

    if (isProgram) {
      const prog = courseId ? programMap.get(courseId) : null;
      if (!prog || !prog.weekdays.includes(day)) {
        removedHallucinations += 1;
        continue;
      }
      // 프로그램은 반드시 DB의 실제 수업 시작·종료 시간을 사용
      if (hasConflictWithExisting(day, prog.startTime, prog.endTime) || hasConflictWithAccepted(day, prog.startTime, prog.endTime)) {
        removedConflicts += 1;
        continue;
      }
      accepted.push({
        day,
        dayLabel: DAY_LABELS[day],
        startTime: prog.startTime,
        endTime: prog.endTime,
        kind: 'PROGRAM',
        courseId: prog.courseId,
        facilityId: null,
        centerId: prog.centerId,
        centerName: prog.centerName,
        title: prog.name,
        sportOrType: prog.sport,
        fee: prog.fee,
        reason,
        href: `#/programs/${encodeURIComponent(prog.courseId)}`,
      });
      continue;
    }

    if (isFacility) {
      const fac = facilityId ? facilityMap.get(facilityId) : null;
      if (!fac || !fac.weekdays.includes(day)) {
        removedHallucinations += 1;
        continue;
      }
      const slot = chooseValidFacilitySlot(fac, preferredTimeSlot, raw.startTime, raw.endTime);
      if (!slot) {
        removedHallucinations += 1;
        continue;
      }
      if (hasConflictWithExisting(day, slot.startTime, slot.endTime) || hasConflictWithAccepted(day, slot.startTime, slot.endTime)) {
        removedConflicts += 1;
        continue;
      }
      accepted.push({
        day,
        dayLabel: DAY_LABELS[day],
        startTime: slot.startTime,
        endTime: slot.endTime,
        kind: 'FACILITY',
        courseId: null,
        facilityId: fac.facilityId,
        centerId: fac.centerId,
        centerName: fac.centerName,
        title: fac.name,
        sportOrType: fac.type,
        fee: fac.hourlyFee,
        reason,
        href: `#/facilities/${encodeURIComponent(fac.facilityId)}`,
      });
      continue;
    }

    removedHallucinations += 1;
  }

  // 안전 폴백: AI 결과 검증 후 0건이면 실제 DB 후보에서 충돌 없는 일정 자동 구성
  let usedFallback = false;
  if (accepted.length === 0 && (programs.length > 0 || facilities.length > 0)) {
    usedFallback = true;
    const prefDaySet = new Set(preferredDays);
    const orderedDays = [
      ...preferredDays,
      ...DAY_CODES.filter(d => !prefDaySet.has(d)),
    ];

    // 1) 선호 요일·시간대와 맞는 프로그램 우선 배치
    for (const day of orderedDays) {
      if (accepted.length >= weeklyFrequency) break;
      const prog = programs.find(
        p => p.weekdays.includes(day)
          && !hasConflictWithExisting(day, p.startTime, p.endTime)
          && !hasConflictWithAccepted(day, p.startTime, p.endTime),
      );
      if (prog) {
        accepted.push({
          day,
          dayLabel: DAY_LABELS[day],
          startTime: prog.startTime,
          endTime: prog.endTime,
          kind: 'PROGRAM',
          courseId: prog.courseId,
          facilityId: null,
          centerId: prog.centerId,
          centerName: prog.centerName,
          title: prog.name,
          sportOrType: prog.sport,
          fee: prog.fee,
          reason: `${prog.centerName}의 실제 모집 중인 ${prog.sport} 강좌를 기존 일정과 겹치지 않게 배치했습니다.`,
          href: `#/programs/${encodeURIComponent(prog.courseId)}`,
        });
        continue;
      }
      // 2) 프로그램이 없으면 시설 대관 슬롯 배치
      for (const fac of facilities) {
        if (!fac.weekdays.includes(day)) continue;
        const slot = chooseValidFacilitySlot(fac, preferredTimeSlot, null, null);
        if (!slot) continue;
        if (hasConflictWithExisting(day, slot.startTime, slot.endTime) || hasConflictWithAccepted(day, slot.startTime, slot.endTime)) {
          continue;
        }
        accepted.push({
          day,
          dayLabel: DAY_LABELS[day],
          startTime: slot.startTime,
          endTime: slot.endTime,
          kind: 'FACILITY',
          courseId: null,
          facilityId: fac.facilityId,
          centerId: fac.centerId,
          centerName: fac.centerName,
          title: fac.name,
          sportOrType: fac.type,
          fee: fac.hourlyFee,
          reason: `${fac.centerName}의 ${fac.type} 대관 가능 시간을 기존 일정과 겹치지 않게 배치했습니다.`,
          href: `#/facilities/${encodeURIComponent(fac.facilityId)}`,
        });
        break;
      }
    }
  }

  accepted.sort((a, b) => (DAY_ORDER[a.day] - DAY_ORDER[b.day]) || a.startTime.localeCompare(b.startTime));

  return {
    timetable: accepted,
    removedConflicts,
    removedHallucinations,
    usedFallback,
  };
}

// ── Gemini 단일 호출 스키마 및 프롬프트 ──────────────────────────────
const TIMETABLE_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    summary: { type: 'STRING' },
    timetable: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          day: { type: 'STRING', enum: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] },
          startTime: { type: 'STRING' },
          endTime: { type: 'STRING' },
          kind: { type: 'STRING', enum: ['PROGRAM', 'FACILITY'] },
          courseId: { type: 'STRING' },
          facilityId: { type: 'STRING' },
          reason: { type: 'STRING' },
        },
        required: ['day', 'startTime', 'endTime', 'kind', 'courseId', 'facilityId', 'reason'],
      },
    },
  },
  required: ['summary', 'timetable'],
};

function buildTimetablePrompt({ reqParams, selectedCenters, existingSchedules, programs, facilities }) {
  const slotInfo = TIME_SLOTS[reqParams.preferredTimeSlot] || TIME_SLOTS.ANY;
  return [
    '당신은 대한민국 스포츠센터 통합 예약 플랫폼 PLAYON의 AI 주간 운동 플래너입니다.',
    '',
    '[엄격한 규칙 — 환각 및 시간 충돌 금지]',
    '1. 반드시 아래 제공된 [모집 가능 강좌(programs)]의 courseId 또는 [대관 가능 시설(facilities)]의 facilityId 중에서만 선택하세요. 목록에 없는 ID는 절대 생성하지 마세요.',
    '2. kind가 "PROGRAM"이면 courseId에 실제 ID를 넣고 facilityId는 ""(빈 문자열)로 두며, day는 해당 강좌의 weekdays 중 하나, startTime/endTime은 강좌의 실제 시간을 그대로 사용하세요.',
    '3. kind가 "FACILITY"이면 facilityId에 실제 ID를 넣고 courseId는 ""(빈 문자열)로 두며, day는 시설의 weekdays 중 하나, startTime~endTime은 openTime~closeTime 안에서 slotMinutes 단위로 설정하세요.',
    '4. [기존 수강·예약 일정(existingSchedules)]과 같은 요일·겹치는 시간대에는 절대 배치하지 마세요. 추천 항목끼리도 같은 요일에 시간이 겹치면 안 됩니다.',
    '5. 사용자의 요청 문구, 선호 요일, 선호 시간대, 목표 주간 횟수(weeklyFrequency)를 최대한 반영해 균형 있게 배치하세요.',
    '6. 각 항목의 reason(1문장)과 전체 summary(1~2문장)를 친절한 한국어로 작성하세요.',
    '',
    `[사용자 요청] ${reqParams.prompt}`,
    `[선호 조건] 요일=${reqParams.preferredDays.join(',')} / 시간대=${reqParams.preferredTimeSlot}(${slotInfo.label}) / 목표 주간 횟수=${reqParams.weeklyFrequency}회`,
    `[대상 등록 센터] ${selectedCenters.map(c => `${c.name}(${c.id})`).join(', ')}`,
    `[기존 수강·예약 일정 (${existingSchedules.length}건)]`,
    JSON.stringify(existingSchedules.map(s => ({ day: s.day, startTime: s.startTime, endTime: s.endTime, title: s.title, centerName: s.centerName }))),
    `[모집 가능 강좌 후보 (${programs.length}건)]`,
    JSON.stringify(programs),
    `[대관 가능 시설 후보 (${facilities.length}건)]`,
    JSON.stringify(facilities),
  ].join('\n');
}

export function createAiScheduleService({
  apiKey = '',
  model = DEFAULT_GEMINI_MODEL,
  useVertexAi = false,
  generateContent = null,
} = {}) {
  const gemini = createGeminiClient({ apiKey, model, useVertexAi, generateContent });

  async function generateWeeklyTimetable(db, userId, body) {
    const reqParams = validateTimetableRequest(body);

    gemini.ensureConfigured();

    const { selectedCenters, existingSchedules, programs, facilities } = await loadMemberTimetableContext(
      db,
      userId,
      reqParams.centerIds,
    );

    if (programs.length === 0 && facilities.length === 0) {
      return {
        summary: '선택한 등록 센터에 현재 모집 중인 공개 강좌나 예약 가능한 시설이 없습니다. 다른 이용 센터를 추가 등록해 보세요.',
        weeklyFrequencyTarget: reqParams.weeklyFrequency,
        selectedCenters: selectedCenters.map(c => ({ id: c.id, name: c.name })),
        existingSchedules,
        timetable: [],
        warnings: ['선택한 센터에 예약 가능한 강좌·시설 후보가 없습니다.'],
        stats: {
          candidatePrograms: 0,
          candidateFacilities: 0,
          existingCount: existingSchedules.length,
          removedConflicts: 0,
          removedHallucinations: 0,
        },
      };
    }

    // 요청당 Gemini 최대 1회 호출
    const prompt = buildTimetablePrompt({
      reqParams,
      selectedCenters,
      existingSchedules,
      programs,
      facilities,
    });
    const { parsed: aiData } = await gemini.generateJson({
      contents: prompt,
      responseSchema: TIMETABLE_RESPONSE_SCHEMA,
      temperature: 0.2,
      stage: 'weekly-timetable',
      defaultErrorMessage: 'AI 시간표 생성 중 일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
    });

    // 결정론적 환각 차단 + 기존 수강/예약 및 추천 간 시간 충돌 재검증
    const filtered = validateAndFilterTimetable(aiData?.timetable, {
      programs,
      facilities,
      existingSchedules,
      preferredDays: reqParams.preferredDays,
      preferredTimeSlot: reqParams.preferredTimeSlot,
      weeklyFrequency: reqParams.weeklyFrequency,
    });

    const warnings = [];
    if (filtered.removedConflicts > 0) {
      warnings.push(`기존 수강·예약 또는 추천 항목 간 시간이 겹치는 ${filtered.removedConflicts}건은 자동으로 제외했습니다.`);
    }
    if (filtered.timetable.length === 0) {
      warnings.push('기존 일정과 겹치지 않는 추천 시간표를 구성하지 못했습니다. 선호 요일이나 시간대를 넓혀 다시 시도해 주세요.');
    } else if (filtered.timetable.length < reqParams.weeklyFrequency) {
      warnings.push(`충돌 없는 가능 일정 기준으로 목표(${reqParams.weeklyFrequency}회) 중 ${filtered.timetable.length}회를 배치했습니다.`);
    }

    const summary = !filtered.usedFallback && typeof aiData?.summary === 'string' && aiData.summary.trim()
      ? aiData.summary.trim().slice(0, 400)
      : `내가 등록한 센터의 실제 강좌·시설 중 기존 일정과 겹치지 않는 주 ${filtered.timetable.length}회 맞춤 시간표를 구성했습니다.`;

    return {
      summary,
      weeklyFrequencyTarget: reqParams.weeklyFrequency,
      selectedCenters: selectedCenters.map(c => ({ id: c.id, name: c.name })),
      existingSchedules,
      timetable: filtered.timetable,
      warnings,
      stats: {
        candidatePrograms: programs.length,
        candidateFacilities: facilities.length,
        existingCount: existingSchedules.length,
        removedConflicts: filtered.removedConflicts,
        removedHallucinations: filtered.removedHallucinations,
      },
    };
  }

  return {
    generateWeeklyTimetable,
  };
}
