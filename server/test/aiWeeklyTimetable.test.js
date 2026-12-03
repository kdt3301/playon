import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createTestDb } from './helpers/testDb.js';
import { startServer, ORIGIN } from './helpers/api.js';
import {
  createAiScheduleService,
  timesOverlap,
  validateAndFilterTimetable,
  validateTimetableRequest,
} from '../src/services/aiScheduleService.js';

describe('aiScheduleService 단위 테스트 (충돌·환각 검증)', () => {
  test('시간 겹침 경계값 판별: 반열린 구간 [start, end)', () => {
    assert.equal(timesOverlap('19:00', '20:00', '20:00', '21:00'), false);
    assert.equal(timesOverlap('19:00', '19:50', '19:30', '20:30'), true);
    assert.equal(timesOverlap('07:00', '08:00', '07:00', '08:00'), true);
  });

  test('요청 파라미터 검증: 유효하지 않은 요일/횟수/시간대 차단', () => {
    assert.throws(() => validateTimetableRequest({ weeklyFrequency: 0 }), err => err.status === 400);
    assert.throws(() => validateTimetableRequest({ weeklyFrequency: 9 }), err => err.status === 400);
    assert.throws(() => validateTimetableRequest({ preferredTimeSlot: 'MIDNIGHT' }), err => err.status === 400);
    assert.throws(() => validateTimetableRequest({ preferredDays: ['INVALID'] }), err => err.status === 400);

    const ok = validateTimetableRequest({
      prompt: '수영이랑 배드민턴 짜줘',
      preferredDays: ['MON', 'WED', 'FRI'],
      preferredTimeSlot: 'EVENING',
      weeklyFrequency: 3,
      centerIds: ['c-1', 2],
    });
    assert.deepEqual(ok.centerIds, ['c-1', '2']);
    assert.equal(ok.weeklyFrequency, 3);
  });

  test('환각 ID 제거 + 기존 일정 충돌 제거 + 추천 간 겹침 제거', () => {
    const programs = [
      { courseId: 'p-swim', centerId: 'c-1', centerName: '영등포센터', name: '저녁 수영', sport: '수영', fee: 62000, startTime: '19:00', endTime: '19:50', weekdays: ['MON', 'WED', 'FRI'] },
    ];
    const facilities = [
      { facilityId: 'f-bad', centerId: 'c-1', centerName: '영등포센터', name: '배드민턴장', type: '배드민턴장', openTime: '09:00', closeTime: '21:00', slotMinutes: 60, hourlyFee: 16000, weekdays: ['MON', 'TUE', 'WED', 'THU', 'FRI'] },
    ];
    const existingSchedules = [
      { kind: 'PROGRAM', source: 'ENROLLED', id: 'p-old', centerId: 'c-1', centerName: '영등포센터', title: '기존 헬스', sportOrType: '헬스', day: 'MON', dayLabel: '월', startTime: '19:00', endTime: '20:00' },
    ];

    const res = validateAndFilterTimetable(
      [
        // 1) 기존 일정(MON 19:00~20:00)과 충돌 → 제거
        { day: 'MON', startTime: '19:00', endTime: '19:50', kind: 'PROGRAM', courseId: 'p-swim', facilityId: '', reason: '월요일 충돌' },
        // 2) 환각 courseId → 제거
        { day: 'TUE', startTime: '19:00', endTime: '19:50', kind: 'PROGRAM', courseId: 'fake-id', facilityId: '', reason: '환각' },
        // 3) 강좌 실제 요일에 없는 요일(TUE)로 배치 → 환각 제거
        { day: 'TUE', startTime: '19:00', endTime: '19:50', kind: 'PROGRAM', courseId: 'p-swim', facilityId: '', reason: '잘못된 요일' },
        // 4) 유효한 수요일 수영 (AI가 이상한 시간을 써도 DB 실제 시간 19:00~19:50 강제 적용)
        { day: 'WED', startTime: '21:00', endTime: '22:00', kind: 'PROGRAM', courseId: 'p-swim', facilityId: '', reason: '수요일 수영' },
        // 5) 수요일 19:30~20:30 배드민턴 → #4(19:00~19:50)와 겹침 → 제거
        { day: 'WED', startTime: '19:30', endTime: '20:30', kind: 'FACILITY', courseId: '', facilityId: 'f-bad', reason: '수요일 겹침' },
        // 6) 유효한 목요일 19:00~20:00 배드민턴
        { day: 'THU', startTime: '19:00', endTime: '20:00', kind: 'FACILITY', courseId: '', facilityId: 'f-bad', reason: '목요일 배드민턴' },
      ],
      {
        programs,
        facilities,
        existingSchedules,
        preferredDays: ['MON', 'TUE', 'WED', 'THU', 'FRI'],
        preferredTimeSlot: 'EVENING',
        weeklyFrequency: 3,
      },
    );

    assert.equal(res.removedHallucinations, 2);
    assert.equal(res.removedConflicts, 2);
    assert.equal(res.timetable.length, 2);
    assert.equal(res.timetable[0].day, 'WED');
    assert.equal(res.timetable[0].startTime, '19:00'); // DB 실제 시간 강제
    assert.equal(res.timetable[0].endTime, '19:50');
    assert.equal(res.timetable[1].day, 'THU');
    assert.equal(res.timetable[1].facilityId, 'f-bad');
  });
});

// ── 통합 테스트 (Express + 로컬 테스트 MySQL playon_test_ai_tt) ──────
const { db, skip } = await createTestDb('ai_tt');
let api, noKeyApi, admin, owner, member, freshMember;
let geminiCalls = 0;
let mockMode = 'conflict_test';
let reservedWeekdayCode = 'WED';

const mockScheduler = createAiScheduleService({
  apiKey: 'mock-key',
  generateContent: async () => {
    geminiCalls += 1;
    if (mockMode === '429') {
      const err = new Error('RESOURCE_EXHAUSTED');
      err.status = 429;
      throw err;
    }
    return {
      text: JSON.stringify({
        summary: '평일 퇴근 후 기존 일정과 겹치지 않도록 수영 강좌와 배드민턴 대관을 배치했습니다.',
        timetable: [
          // 1) 기존 수강(MON 19:00~19:50)과 충돌 → 제거되어야 함
          { day: 'MON', startTime: '19:00', endTime: '19:50', kind: 'PROGRAM', courseId: 'tt-prog-swim', facilityId: '', reason: '월요일 충돌 테스트' },
          // 2) 기존 대관(reservedWeekdayCode 19:00~20:00)과 충돌 → 제거되어야 함
          { day: reservedWeekdayCode, startTime: '19:00', endTime: '20:00', kind: 'FACILITY', courseId: '', facilityId: 'tt-fac-bad', reason: '기존 대관 충돌 테스트' },
          // 3) 환각 courseId → 제거되어야 함
          { day: 'TUE', startTime: '19:00', endTime: '19:50', kind: 'PROGRAM', courseId: 'hallucinated-course-999', facilityId: '', reason: '환각' },
          // 4) 유효한 화요일 수영 강좌 → 유지
          { day: 'TUE', startTime: '19:00', endTime: '19:50', kind: 'PROGRAM', courseId: 'tt-prog-swim', facilityId: '', reason: '화요일 저녁 수영' },
          // 5) 유효한 목요일 배드민턴 대관 → 유지
          { day: 'THU', startTime: '19:00', endTime: '20:00', kind: 'FACILITY', courseId: '', facilityId: 'tt-fac-bad', reason: '목요일 저녁 배드민턴' },
          // 6) #5와 겹치는 목요일 대관 → 제거되어야 함
          { day: 'THU', startTime: '19:30', endTime: '20:30', kind: 'FACILITY', courseId: '', facilityId: 'tt-fac-bad', reason: '추천 간 충돌' },
        ],
      }),
    };
  },
});

before(async () => {
  if (skip) return;
  api = await startServer(db, { aiScheduler: mockScheduler });
  noKeyApi = await startServer(db, { config: { gemini: { apiKey: '', model: 'gemini-2.5-flash' } } });

  admin = await api.loginAs('ADMIN', '시간표 관리자');
  owner = await api.loginAs('CENTER_OPERATOR', '시간표 운영자');
  member = await api.loginAs('USER', '시간표 회원');
  freshMember = await api.loginAs('USER', '미등록 회원');

  // 센터 생성
  await db.query(
    `INSERT INTO center (id, name, region, address, operating_hours, approval_status, operation_status, business_status)
     VALUES ('tt-center-1', '영등포 제1스포츠센터', '서울특별시 영등포구', '서울특별시 영등포구 신풍로 1', '평일 06:00 ~ 22:00', 'APPROVED', 'ACTIVE', 'OPEN')`,
  );
  await db.query(
    `INSERT INTO center_operator (id, user_id, center_id, membership_status, granted_by)
     VALUES ('op-tt-1', ?, 'tt-center-1', 'ACTIVE', ?)`,
    [owner.id, admin.id],
  );
  // member와 owner 모두 이용 센터로 등록
  await db.query(
    `INSERT INTO user_registered_center (user_id, center_id) VALUES (?, 'tt-center-1'), (?, 'tt-center-1')`,
    [member.id, owner.id],
  );

  // 기존 수강 프로그램 (월요일 19:00~19:50 — member가 이미 수강 신청함)
  await db.query(
    `INSERT INTO program (id, center_id, name, sport, description, fee, start_date, end_date, start_time, end_time, capacity, application_start, application_end, application_type, visibility, recruitment_control, restricted, created_by, updated_by)
     VALUES
       ('tt-prog-existing', 'tt-center-1', '기존 수강 헬스반', '헬스', '기존 수강', 50000, CURDATE(), DATE_ADD(CURDATE(), INTERVAL 60 DAY), '19:00:00', '19:50:00', 20, DATE_SUB(NOW(3), INTERVAL 5 DAY), DATE_ADD(NOW(3), INTERVAL 20 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, ?, ?),
       ('tt-prog-swim', 'tt-center-1', '퇴근 후 성인 수영반', '수영', '저녁 수영', 62000, CURDATE(), DATE_ADD(CURDATE(), INTERVAL 60 DAY), '19:00:00', '19:50:00', 20, DATE_SUB(NOW(3), INTERVAL 5 DAY), DATE_ADD(NOW(3), INTERVAL 20 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, ?, ?)`,
    [owner.id, owner.id, owner.id, owner.id],
  );
  await db.query(
    `INSERT INTO program_weekday (program_id, weekday) VALUES
      ('tt-prog-existing', 1),
      ('tt-prog-swim', 1), ('tt-prog-swim', 2), ('tt-prog-swim', 5)`,
  );
  await db.query(
    `INSERT INTO program_application (id, user_id, program_id, display_number, enrollment_status)
     VALUES ('pa-tt-1', ?, 'tt-prog-existing', 'C-20261202-0001', 'APPLIED')`,
    [member.id],
  );

  // 대관 시설 (배드민턴장: 월~토 09:00~21:00)
  await db.query(
    `INSERT INTO facility (id, center_id, name, type, description, rules, location, max_capacity, open_time, close_time, slot_minutes, hourly_fee, visibility, booking_control, restricted, created_by, updated_by)
     VALUES ('tt-fac-bad', 'tt-center-1', '실내 배드민턴장', '배드민턴장', '배드민턴', '실내화', '2층', 16, '09:00:00', '21:00:00', 60, 16000, 'PUBLIC', 'ACTIVE', FALSE, ?, ?)`,
    [owner.id, owner.id],
  );
  await db.query(
    `INSERT INTO facility_weekday (facility_id, weekday) VALUES
      ('tt-fac-bad', 1), ('tt-fac-bad', 2), ('tt-fac-bad', 3), ('tt-fac-bad', 4), ('tt-fac-bad', 5), ('tt-fac-bad', 6)`,
  );

  // 다음 수요일(weekday=3)에 기존 시설 예약 추가 (충돌 테스트용)
  // CURDATE() 기준 다음 수요일 날짜 계산
  const [[wedRow]] = await db.query(
    `SELECT DATE_FORMAT(DATE_ADD(CURDATE(), INTERVAL ((4 - DAYOFWEEK(CURDATE()) + 7) % 7 + IF(DAYOFWEEK(CURDATE()) = 4, 7, 0)) DAY), '%Y-%m-%d') AS next_wed`,
  );
  reservedWeekdayCode = 'WED';
  await db.query(
    `INSERT INTO facility_reservation (id, user_id, facility_id, display_number, reservation_date, start_time, end_time, reservation_status, estimated_fee)
     VALUES ('fr-tt-1', ?, 'tt-fac-bad', 'F-20261202-0001', ?, '19:00:00', '20:00:00', 'CONFIRMED', 16000)`,
    [member.id, wedRow.next_wed],
  );
});

after(async () => {
  if (skip) return;
  await api.close();
  await noKeyApi.close();
  await db.end();
});

describe('POST /api(/v1)/ai/weekly-timetable 통합 테스트', { skip }, () => {
  test('권한 및 미등록 센터 검증: 비로그인 401, ADMIN 403, 미등록 회원 400', async () => {
    const body = { prompt: '주 3회 운동 시간표 짜줘' };
    assert.equal((await api.call('POST', '/ai/weekly-timetable', { body })).status, 401);
    assert.equal((await api.call('POST', '/ai/weekly-timetable', { cookie: admin.cookie, body })).status, 403);
    const noCenter = await api.call('POST', '/ai/weekly-timetable', { cookie: freshMember.cookie, body });
    assert.equal(noCenter.status, 400);
    assert.equal(noCenter.body.error.code, 'NO_REGISTERED_CENTERS');
  });

  test('기존 수강·예약 충돌 제거 + 추천 간 겹침 제거 + 환각 ID 차단 + Gemini 1회 호출', async () => {
    geminiCalls = 0;
    mockMode = 'conflict_test';

    const res = await api.call('POST', '/ai/weekly-timetable', {
      cookie: member.cookie,
      body: {
        prompt: '평일 퇴근 후 주 3회로 수영 2번, 배드민턴 1번 섞어서 짜줘',
        preferredDays: ['MON', 'TUE', 'WED', 'THU', 'FRI'],
        preferredTimeSlot: 'EVENING',
        weeklyFrequency: 3,
        centerIds: ['tt-center-1'],
      },
    });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(geminiCalls, 1, '요청당 Gemini 호출은 최대 1회여야 함');
    assert.equal(res.body.existingSchedules.length, 2); // MON 기존 수강 + WED 기존 대관
    assert.equal(res.body.stats.removedConflicts, 3); // MON 충돌 + WED 충돌 + THU 추천 간 충돌
    assert.equal(res.body.stats.removedHallucinations, 1); // fake courseId
    assert.equal(res.body.timetable.length, 2);
    assert.equal(res.body.timetable[0].day, 'TUE');
    assert.equal(res.body.timetable[0].courseId, 'tt-prog-swim');
    assert.equal(res.body.timetable[0].href, '#/programs/tt-prog-swim');
    assert.equal(res.body.timetable[1].day, 'THU');
    assert.equal(res.body.timetable[1].facilityId, 'tt-fac-bad');
    assert.equal(res.body.timetable[1].href, '#/facilities/tt-fac-bad');
    assert.ok(res.body.warnings.some(w => w.includes('3건')));
  });

  test('/api/ai/weekly-timetable 단축 경로, CENTER_OPERATOR 이용, 429 및 503 처리', async () => {
    const { createApp } = await import('../src/app.js');
    const app = createApp({ db, config: { clientOrigins: [ORIGIN] }, aiScheduler: mockScheduler });
    const server = await new Promise(resolve => { const s = app.listen(0, () => resolve(s)); });
    const url = `http://127.0.0.1:${server.address().port}/api/ai/weekly-timetable`;
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Cookie: owner.cookie },
        body: JSON.stringify({ prompt: '주 2회 저녁 시간표', weeklyFrequency: 2 }),
      });
      const data = await resp.json();
      assert.equal(resp.status, 200, JSON.stringify(data));
      assert.ok(data.timetable.length >= 1);
    } finally {
      await new Promise(resolve => server.close(resolve));
    }

    mockMode = '429';
    const limited = await api.call('POST', '/ai/weekly-timetable', {
      cookie: member.cookie,
      body: { prompt: '주 3회 시간표' },
    });
    assert.equal(limited.status, 429);
    assert.equal(limited.body.errorCode, 'AI_QUOTA_EXCEEDED');
    assert.equal(limited.body.error.message, '현재 AI 무료 호출 한도(토큰)를 일시적으로 초과했습니다. 약 1분 후 다시 시도해 주세요.');

    const noKey = await noKeyApi.call('POST', '/ai/weekly-timetable', {
      cookie: member.cookie,
      body: { prompt: '주 3회 시간표' },
    });
    assert.equal(noKey.status, 503);
    assert.equal(noKey.body.error.message, 'AI 서비스 설정(GEMINI_API_KEY)이 필요합니다.');
  });
});
