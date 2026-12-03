import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createTestDb } from './helpers/testDb.js';
import { startServer } from './helpers/api.js';
import { koreaToday, programSessions, toKoreaMinute } from '../src/programs/rules.js';

// 프로그램 API 통합 테스트 (로컬 MySQL playon_test_programs)
const { db, skip } = await createTestDb('programs');
let api;
before(async () => { if (!skip) api = await startServer(db); });
after(async () => { if (skip) return; await api.close(); await db.end(); });

const DAY = 86400000;
const dayFromNow = n => koreaToday(new Date(Date.now() + n * DAY));
const minuteFromNow = days => toKoreaMinute(new Date(Date.now() + days * DAY));

const programInput = (centerId, overrides = {}) => ({
  centerId, name: '초급 수영', sport: '수영', description: '물에 익숙해지기', fee: 50000, capacity: 3,
  startDate: dayFromNow(14), endDate: dayFromNow(60), weekdays: [3, 1], startTime: '10:00', endTime: '11:00',
  applicationStart: minuteFromNow(-1), applicationEnd: minuteFromNow(10), applicationType: 'direct', ...overrides,
});

let centerSeq = 0;
async function centerFor(operatorId, sports = ['수영', '헬스'], { name } = {}) {
  centerSeq += 1;
  const id = `pc-${centerSeq}-${randomUUID().slice(0, 8)}`;
  await db.query("INSERT INTO center (id, name, address, operating_hours) VALUES (?, ?, '주소', '09:00 ~ 21:00')", [id, name || `테스트센터${centerSeq}`]);
  for (const sport of sports) await db.query('INSERT INTO center_sport VALUES (?, ?)', [id, sport]);
  await db.query('INSERT INTO center_operator (id, user_id, center_id, granted_by) VALUES (?, ?, ?, ?)', [randomUUID(), operatorId, id, operatorId]);
  return id;
}
const publish = id => db.query("UPDATE program SET visibility = 'PUBLIC' WHERE id = ?", [id]);

// 유효 신청 n건을 SQL로 직접 추가 (4-3 수강 신청 API 전 단계라서)
let numberSeq = 0;
async function addApplicants(programId, n, { appliedAt = new Date() } = {}) {
  for (let i = 0; i < n; i += 1) {
    const userId = randomUUID();
    numberSeq += 1;
    await db.query('INSERT INTO `user` (id, display_name, email) VALUES (?, ?, ?)', [userId, '신청자', `${userId}@example.invalid`]);
    await db.query('INSERT INTO program_application (id, user_id, program_id, display_number, applied_at) VALUES (?, ?, ?, ?, ?)',
      [randomUUID(), userId, programId, `C-20261118-${String(numberSeq).padStart(4, '0')}`, appliedAt]);
  }
}

describe('프로그램 등록 (운영자)', { skip }, () => {
  let operator, centerId;
  before(async () => { operator = await api.loginAs('CENTER_OPERATOR'); centerId = await centerFor(operator.id); });

  test('내가 운영하는 센터 목록', async () => {
    const res = await api.call('GET', '/operator/centers', { cookie: operator.cookie });
    assert.deepEqual(res.body.items.map(c => c.id), [centerId]);
    assert.deepEqual(res.body.items[0].sports, ['수영', '헬스']);
    assert.equal(res.body.items[0].canManage, true);
    assert.equal(typeof res.body.items[0].address, 'string'); // 5-4: 내 센터 화면에 주소 표시
    assert.ok(res.body.items[0].address.length > 0);
  });

  test('운영자만 등록 가능, 남의 센터는 403', async () => {
    const user = await api.loginAs('USER');
    const admin = await api.loginAs('ADMIN');
    const other = await api.loginAs('CENTER_OPERATOR');
    assert.equal((await api.call('POST', '/programs', { cookie: user.cookie, body: programInput(centerId) })).status, 403);
    assert.equal((await api.call('POST', '/programs', { cookie: admin.cookie, body: programInput(centerId) })).status, 403, '관리자는 직접 등록 불가');
    assert.equal((await api.call('POST', '/programs', { cookie: other.cookie, body: programInput(centerId) })).status, 403);
  });

  test('입력 검증: 회차 0개, 시간 순서, 모집 마감이 운영 종료 뒤, 센터 종목이 아님', async () => {
    // 하루짜리 기간인데 그날 요일이 아닌 요일 선택 → 회차 0개
    const oneDay = dayFromNow(20);
    const wrongDay = (new Date(`${oneDay}T00:00:00Z`).getUTCDay() + 1) % 7;
    let res = await api.call('POST', '/programs', { cookie: operator.cookie, body: programInput(centerId, { startDate: oneDay, endDate: oneDay, weekdays: [wrongDay] }) });
    assert.equal(res.status, 400);
    assert.ok(res.body.error.fieldErrors.sessions);
    res = await api.call('POST', '/programs', { cookie: operator.cookie, body: programInput(centerId, { startTime: '11:00', endTime: '10:00', applicationEnd: minuteFromNow(90), fee: -1 }) });
    for (const field of ['endTime', 'applicationEnd', 'fee']) assert.ok(res.body.error.fieldErrors[field], field);
    res = await api.call('POST', '/programs', { cookie: operator.cookie, body: programInput(centerId, { sport: '요가' }) });
    assert.equal(res.status, 400);
    assert.ok(res.body.error.fieldErrors.sport);
  });

  test('등록 성공: 비공개로 저장되고 공개 목록·상세에는 없음', async () => {
    const res = await api.call('POST', '/programs', { cookie: operator.cookie, body: programInput(centerId) });
    assert.equal(res.status, 201);
    assert.equal(res.body.visibility, 'PRIVATE');
    assert.equal(res.body.managementStatus, 'INACTIVE');
    assert.equal(res.body.publicVisible, false);
    assert.equal(res.body.applicationStatus, '비공개');
    assert.deepEqual(res.body.weekdays, [1, 3], '요일 정렬');
    assert.equal(res.body.applicationStart, programInput(centerId).applicationStart, '한국 시간 형식 그대로');
    assert.equal((await api.call('GET', `/programs/${res.body.id}`)).status, 404);
    assert.ok(!(await api.call('GET', '/programs')).body.items.some(p => p.id === res.body.id));
    assert.ok((await api.call('GET', '/operator/programs', { cookie: operator.cookie })).body.items.some(p => p.id === res.body.id), '운영자 목록에는 있음');

    // 비공개 프로그램 상세: 본인 운영자·관리자는 200 조회 가능, 일반 회원·타인 운영자는 404 유지
    const ownerDetail = await api.call('GET', `/programs/${res.body.id}`, { cookie: operator.cookie });
    assert.equal(ownerDetail.status, 200);
    assert.equal(ownerDetail.body.id, res.body.id);
    assert.equal(ownerDetail.body.publicVisible, false);
    const adminDetail = await api.call('GET', `/programs/${res.body.id}`, { cookie: (await api.loginAs('ADMIN')).cookie });
    assert.equal(adminDetail.status, 200);
    assert.equal((await api.call('GET', `/programs/${res.body.id}`, { cookie: (await api.loginAs('USER')).cookie })).status, 404);
    assert.equal((await api.call('GET', `/programs/${res.body.id}`, { cookie: (await api.loginAs('CENTER_OPERATOR')).cookie })).status, 404);
  });
});

describe('공개 목록·상태·정렬', { skip }, () => {
  let operator, centerId;
  before(async () => { operator = await api.loginAs('CENTER_OPERATOR'); centerId = await centerFor(operator.id, ['수영', '헬스', '요가'], { name: '정렬센터' }); });

  async function create(overrides) {
    const res = await api.call('POST', '/programs', { cookie: operator.cookie, body: programInput(centerId, overrides) });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    await publish(res.body.id);
    return res.body.id;
  }

  test('공개 후 상세: 신청 가능, 남은 자리, 첫 수업일이 실제 요일', async () => {
    const id = await create({ name: '상세확인' });
    const res = await api.call('GET', `/programs/${id}`);
    assert.equal(res.body.applicationStatus, '신청 가능');
    assert.equal(res.body.canApply, true);
    assert.equal(res.body.remainingSeats, 3);
    assert.ok([1, 3].includes(new Date(`${res.body.firstSessionDate}T00:00:00Z`).getUTCDay()), '월·수 중 하나');
    assert.equal(res.body.sessionCount, programSessions({ startDate: res.body.startDate, endDate: res.body.endDate, weekdays: [1, 3] }).sessionCount);
    assert.match(res.body.schedule, /월·수 10:00 ~ 11:00/);
  });

  test('모집 상태: 모집 예정 / 모집 마감 / 정원 마감 / 모집 중단 / 운영 종료', async () => {
    const soon = await create({ name: '모집예정', applicationStart: minuteFromNow(2), applicationEnd: minuteFromNow(10) });
    const full = await create({ name: '정원마감', capacity: 2 });
    await addApplicants(full, 2);
    const paused = await create({ name: '모집중단', managementStatus: 'PAUSED' });
    const closed = await create({ name: '모집마감' });
    await db.query('UPDATE program SET application_start = ?, application_end = ? WHERE id = ?', [new Date(Date.now() - 5 * DAY), new Date(Date.now() - DAY), closed]);
    const ended = await create({ name: '운영종료' });
    await db.query('UPDATE program SET start_date = ?, end_date = ?, application_start = ?, application_end = ? WHERE id = ?',
      [dayFromNow(-30), dayFromNow(-2), new Date(Date.now() - 40 * DAY), new Date(Date.now() - 31 * DAY), ended]);
    const status = async id => (await api.call('GET', `/programs/${id}`)).body;
    assert.equal((await status(soon)).applicationStatus, '모집 예정');
    const fullDto = await status(full);
    assert.equal(fullDto.applicationStatus, '정원 마감');
    assert.equal(fullDto.remainingSeats, 0);
    assert.equal((await status(paused)).applicationStatus, '모집 중단');
    assert.equal((await status(closed)).applicationStatus, '모집 마감');
    const endedDto = await status(ended);
    assert.equal(endedDto.applicationStatus, '운영 종료');
    assert.equal(endedDto.nextSessionDate, null);
  });

  test('검색·종목·센터 필터', async () => {
    await create({ name: '아침 요가', sport: '요가' });
    let res = await api.call('GET', `/programs?search=${encodeURIComponent('정렬센터 요가')}`);
    assert.deepEqual(res.body.items.map(p => p.name), ['아침 요가']);
    res = await api.call('GET', `/programs?search=${encodeURIComponent('아침요가')}`);
    assert.deepEqual(res.body.items.map(p => p.name), ['아침 요가'], '붙여 써도 찾음');
    res = await api.call('GET', `/programs?sport=${encodeURIComponent('요가')}&centerId=${centerId}`);
    assert.ok(res.body.items.every(p => p.sport === '요가' && p.centerId === centerId));
  });

  test('정렬: 인기(신청 수 → 최근 신청), 수강료, 마감 임박, 최신', async () => {
    const op = await api.loginAs('CENTER_OPERATOR');
    const c = await centerFor(op.id, ['헬스'], { name: '인기센터' });
    const make = async (name, extra = {}) => {
      const res = await api.call('POST', '/programs', { cookie: op.cookie, body: programInput(c, { name, sport: '헬스', capacity: 10, ...extra }) });
      await publish(res.body.id);
      return res.body.id;
    };
    const a = await make('인기A', { fee: 30000, applicationEnd: minuteFromNow(8) });
    const b = await make('인기B', { fee: 10000, applicationEnd: minuteFromNow(3) });
    const d = await make('인기C', { fee: 20000, applicationEnd: minuteFromNow(5) });
    await addApplicants(a, 2, { appliedAt: new Date(Date.now() - 3 * 3600000) });
    await addApplicants(b, 2, { appliedAt: new Date(Date.now() - 1 * 3600000) }); // A와 같은 2명이지만 더 최근
    await addApplicants(d, 1);
    const names = async sort => (await api.call('GET', `/programs?centerId=${c}&sort=${sort}`)).body.items.map(p => p.name);
    assert.deepEqual(await names('popular'), ['인기B', '인기A', '인기C']);
    assert.deepEqual(await names('fee'), ['인기B', '인기C', '인기A']);
    assert.deepEqual(await names('deadline'), ['인기B', '인기C', '인기A']);
    assert.deepEqual(await names('newest'), ['인기C', '인기B', '인기A']);
  });

  test('인기 TOP 3: 순위(rank) 1~3', async () => {
    const res = await api.call('GET', '/programs/popular');
    assert.equal(res.body.items.length, 3);
    assert.deepEqual(res.body.items.map(p => p.rank), [1, 2, 3]);
    const counts = res.body.items.map(p => p.applicantCount);
    assert.deepEqual(counts, [...counts].sort((x, y) => y - x));
  });
});

describe('프로그램 수정 (운영자)', { skip }, () => {
  let operator, centerId;
  before(async () => { operator = await api.loginAs('CENTER_OPERATOR'); centerId = await centerFor(operator.id); });
  const create = async () => (await api.call('POST', '/programs', { cookie: operator.cookie, body: programInput(centerId, { capacity: 5 }) })).body;

  test('남의 프로그램 403, 센터 변경 불가, 비공개 전환은 승인 요청으로', async () => {
    const p = await create();
    const other = await api.loginAs('CENTER_OPERATOR');
    assert.equal((await api.call('PATCH', `/programs/${p.id}`, { cookie: other.cookie, body: { name: '탈취' } })).status, 403);
    assert.equal((await api.call('PATCH', `/programs/${p.id}`, { cookie: operator.cookie, body: { centerId: 'other' } })).status, 400);
    assert.equal((await api.call('PATCH', `/programs/${p.id}`, { cookie: operator.cookie, body: { managementStatus: 'INACTIVE' } })).status, 400);
  });

  test('신청자 없으면 바로 수정, 모집 중단(PAUSED) 전환', async () => {
    const p = await create();
    const res = await api.call('PATCH', `/programs/${p.id}`, { cookie: operator.cookie, body: { name: '초급 수영 2부', fee: 60000, managementStatus: 'PAUSED', weekdays: [5] } });
    assert.equal(res.status, 200);
    assert.equal(res.body.name, '초급 수영 2부');
    assert.equal(res.body.fee, 60000);
    assert.equal(res.body.recruitmentControl, 'PAUSED');
    assert.deepEqual(res.body.weekdays, [5]);
    assert.equal(res.body.version, p.version + 1);
  });

  test('신청자가 있으면: 정원은 신청 수 이상, 일정·금액 변경은 확인 필요, 신청 방식 변경 불가', async () => {
    const p = await create();
    await addApplicants(p.id, 3);
    let res = await api.call('PATCH', `/programs/${p.id}`, { cookie: operator.cookie, body: { capacity: 2 } });
    assert.equal(res.status, 400);
    assert.ok(res.body.error.fieldErrors.capacity);

    res = await api.call('PATCH', `/programs/${p.id}`, { cookie: operator.cookie, body: { fee: 70000, startTime: '09:00' } });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'CHANGE_CONFIRMATION_REQUIRED');
    assert.match(res.body.error.fieldErrors.fee, /50000 → 70000/);
    res = await api.call('PATCH', `/programs/${p.id}`, { cookie: operator.cookie, body: { fee: 70000, startTime: '09:00', changeAcknowledged: true } });
    assert.equal(res.status, 200);
    const [[audit]] = await db.query("SELECT reason, previous_state, next_state FROM approval_audit WHERE kind = 'PROGRAM' AND target_id = ?", [p.id]);
    assert.match(audit.reason, /수업 시작/);
    assert.equal(audit.next_state.fee, '70000');

    res = await api.call('PATCH', `/programs/${p.id}`, { cookie: operator.cookie, body: { applicationType: 'consultation' } });
    assert.equal(res.status, 409);
    assert.equal((await api.call('PATCH', `/programs/${p.id}`, { cookie: operator.cookie, body: { name: '이름만 변경' } })).status, 200, '일정과 무관한 변경은 확인 불필요');
  });

  test('오래된 버전으로 수정하면 409 STALE_VERSION', async () => {
    const p = await create();
    await api.call('PATCH', `/programs/${p.id}`, { cookie: operator.cookie, body: { name: '먼저 수정' } });
    const stale = await api.call('PATCH', `/programs/${p.id}`, { cookie: operator.cookie, body: { name: '늦은 수정', version: p.version } });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.error.code, 'STALE_VERSION');
  });

  test('운영자 직접 활성화/비활성화 즉시 전환: 모집 마감 프로그램도 비활성화하면 목록·인기 목록에서 즉시 제외', async () => {
    // 모집 기간이 이미 마감된 프로그램을 PUBLIC으로 바로 등록
    const closed = (await api.call('POST', '/programs', {
      cookie: operator.cookie,
      body: programInput(centerId, {
        name: '마감된 비활성화 테스트반',
        visibility: 'PUBLIC',
        applicationStart: '2020-01-01T09:00',
        applicationEnd: '2020-01-10T18:00',
      }),
    }));
    assert.equal(closed.status, 201);
    assert.equal(closed.body.publicVisible, true);
    assert.equal(closed.body.applicationStatus, '모집 마감');
    assert.equal((await api.call('GET', `/programs/${closed.body.id}`)).status, 200);

    // 운영자가 직접 비활성화 → 공개 목록·인기 목록·상세에서 즉시 제외
    const off = await api.call('PATCH', `/programs/${closed.body.id}/visibility`, { cookie: operator.cookie, body: { public: false } });
    assert.equal(off.status, 200);
    assert.equal(off.body.publicVisible, false);
    assert.equal((await api.call('GET', `/programs/${closed.body.id}`)).status, 404);
    const listAfterOff = await api.call('GET', `/programs?centerId=${centerId}`);
    assert.ok(!listAfterOff.body.items.some(item => item.id === closed.body.id));
    const popAfterOff = await api.call('GET', '/programs/popular');
    assert.ok(!popAfterOff.body.items.some(item => item.id === closed.body.id));

    // 다시 활성화 → 즉시 재노출
    const on = await api.call('PATCH', `/programs/${closed.body.id}/visibility`, { cookie: operator.cookie, body: { public: true } });
    assert.equal(on.status, 200);
    assert.equal(on.body.publicVisible, true);
    assert.equal((await api.call('GET', `/programs/${closed.body.id}`)).status, 200);
  });
});

describe('관리자 감독·강제 제한', { skip }, () => {
  test('감독 목록(비공개 포함), 강제 제한 → 공개 숨김, 해제 → 다시 공개, 감사 로그', async () => {
    const operator = await api.loginAs('CENTER_OPERATOR');
    const admin = await api.loginAs('ADMIN');
    const centerId = await centerFor(operator.id);
    const p = (await api.call('POST', '/programs', { cookie: operator.cookie, body: programInput(centerId, { name: '감독대상' }) })).body;
    const list = await api.call('GET', '/admin/programs', { cookie: admin.cookie });
    assert.ok(list.body.items.some(x => x.id === p.id && x.visibility === 'PRIVATE'));
    assert.equal((await api.call('GET', '/admin/programs', { cookie: operator.cookie })).status, 403);

    await publish(p.id);
    assert.equal((await api.call('GET', `/programs/${p.id}`)).status, 200);
    assert.equal((await api.call('PATCH', `/admin/programs/${p.id}/restriction`, { cookie: admin.cookie, body: { restricted: true } })).status, 400, '사유 필수');
    const restricted = await api.call('PATCH', `/admin/programs/${p.id}/restriction`, { cookie: admin.cookie, body: { restricted: true, reason: '허위 정보' } });
    assert.equal(restricted.body.restricted, true);
    assert.equal(restricted.body.restrictedReason, '허위 정보');
    assert.equal((await api.call('GET', `/programs/${p.id}`)).status, 404);
    assert.equal((await api.call('PATCH', `/admin/programs/${p.id}/restriction`, { cookie: admin.cookie, body: { restricted: true, reason: '또' } })).status, 409);

    const lifted = await api.call('PATCH', `/admin/programs/${p.id}/restriction`, { cookie: admin.cookie, body: { restricted: false, reason: '수정 확인' } });
    assert.equal(lifted.body.restricted, false);
    assert.equal(lifted.body.visibility, 'PUBLIC');
    assert.equal((await api.call('GET', `/programs/${p.id}`)).status, 200);
    const [audits] = await db.query("SELECT action FROM approval_audit WHERE kind = 'PROGRAM' AND target_id = ? ORDER BY occurred_at", [p.id]);
    assert.deepEqual(audits.map(a => a.action), ['FORCE_RESTRICTED', 'RESTRICTION_LIFTED']);
  });
});
