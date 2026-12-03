import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createTestDb } from './helpers/testDb.js';
import { startServer } from './helpers/api.js';
import { koreaToday, toKoreaMinute } from '../src/programs/rules.js';

// 수강 신청 API 통합 테스트 (로컬 MySQL playon_test_enrollments)
const { db, skip } = await createTestDb('enrollments');
let api, operator, centerId;

const DAY = 86400000;
const dayFromNow = n => koreaToday(new Date(Date.now() + n * DAY));
const minuteFromNow = days => toKoreaMinute(new Date(Date.now() + days * DAY));
const todayNumber = () => koreaToday().replaceAll('-', '');

before(async () => {
  if (skip) return;
  api = await startServer(db);
  operator = await api.loginAs('CENTER_OPERATOR');
  centerId = `ec-${randomUUID().slice(0, 8)}`;
  await db.query("INSERT INTO center (id, name, address, operating_hours) VALUES (?, '신청센터', '주소', '09:00 ~ 21:00')", [centerId]);
  await db.query("INSERT INTO center_sport VALUES (?, '수영')", [centerId]);
  await db.query('INSERT INTO center_operator (id, user_id, center_id, granted_by) VALUES (?, ?, ?, ?)', [randomUUID(), operator.id, centerId, operator.id]);
});
after(async () => { if (skip) return; await api.close(); await db.end(); });

// 공개된 프로그램 하나 만들기 (등록은 비공개라 SQL로 공개 처리)
async function program(overrides = {}, { publish = true } = {}) {
  const res = await api.call('POST', '/programs', {
    cookie: operator.cookie,
    body: {
      centerId, name: '초급 수영', sport: '수영', description: '소개', fee: 50000, capacity: 5,
      startDate: dayFromNow(14), endDate: dayFromNow(60), weekdays: [1, 3], startTime: '10:00', endTime: '11:00',
      applicationStart: minuteFromNow(-1), applicationEnd: minuteFromNow(10), ...overrides,
    },
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  if (publish) await db.query("UPDATE program SET visibility = 'PUBLIC' WHERE id = ?", [res.body.id]);
  return res.body;
}
const apply = (programId, cookie) => api.call('POST', `/programs/${programId}/applications`, { cookie });

describe('수강 신청', { skip }, () => {
  test('신청 성공: 예약번호 C-오늘-번호, 신청 완료, 신청 당시 수강료, 첫 수업일, 프로그램 인원 반영', async () => {
    const p = await program({ capacity: 3 });
    const member = await api.loginAs('USER');
    const res = await apply(p.id, member.cookie);
    assert.equal(res.status, 201);
    assert.match(res.body.displayNumber, new RegExp(`^C-${todayNumber()}-\\d{4}$`));
    assert.equal(res.body.status, '신청 완료');
    assert.equal(res.body.enrollmentStatus, 'APPLIED');
    assert.equal(res.body.fee, 50000);
    assert.equal(res.body.date, p.firstSessionDate);
    assert.equal(res.body.canCancel, true);
    const detail = (await api.call('GET', `/programs/${p.id}`)).body;
    assert.equal(detail.applicantCount, 1);
    assert.equal(detail.remainingSeats, 2);
  });

  test('예약번호는 같은 날 1씩 증가', async () => {
    const p = await program();
    const a = await apply(p.id, (await api.loginAs('USER')).cookie);
    const b = await apply(p.id, (await api.loginAs('USER')).cookie);
    const seq = n => Number(n.split('-')[2]);
    assert.equal(seq(b.body.displayNumber), seq(a.body.displayNumber) + 1);
  });

  test('권한 검증: 비로그인 401, 운영자도 회원 활동으로 신청 가능, 관리자 403', async () => {
    const p = await program();
    assert.equal((await apply(p.id)).status, 401);
    assert.equal((await apply(p.id, operator.cookie)).status, 201);
    assert.equal((await apply(p.id, (await api.loginAs('ADMIN')).cookie)).status, 403);
  });

  test('같은 프로그램 중복 신청 409 ALREADY_APPLIED', async () => {
    const p = await program();
    const member = await api.loginAs('USER');
    await apply(p.id, member.cookie);
    const again = await apply(p.id, member.cookie);
    assert.equal(again.status, 409);
    assert.equal(again.body.error.code, 'ALREADY_APPLIED');
  });

  test('정원이 차면 409 CAPACITY_EXCEEDED', async () => {
    const p = await program({ capacity: 2 });
    for (let i = 0; i < 2; i += 1) assert.equal((await apply(p.id, (await api.loginAs('USER')).cookie)).status, 201);
    const third = await apply(p.id, (await api.loginAs('USER')).cookie);
    assert.equal(third.status, 409);
    assert.equal(third.body.error.code, 'CAPACITY_EXCEEDED');
  });

  test('⭐ 동시성: 정원 1명에 5명이 동시에 신청해도 1명만 성공', async () => {
    const p = await program({ capacity: 1 });
    const members = await Promise.all([1, 2, 3, 4, 5].map(() => api.loginAs('USER')));
    const results = await Promise.all(members.map(m => apply(p.id, m.cookie)));
    assert.deepEqual(results.map(r => r.status).sort(), [201, 409, 409, 409, 409]);
    const [[{ n }]] = await db.query("SELECT COUNT(*) AS n FROM program_application WHERE program_id = ? AND enrollment_status = 'APPLIED'", [p.id]);
    assert.equal(n, 1);
  });

  test('상담 후 신청 프로그램 409, 비공개 404, 모집 시작 전 409', async () => {
    const member = await api.loginAs('USER');
    const consult = await program({ applicationType: 'consultation' });
    assert.equal((await apply(consult.id, member.cookie)).body.error.code, 'CONSULTATION_REQUIRED');
    const hidden = await program({}, { publish: false });
    assert.equal((await apply(hidden.id, member.cookie)).status, 404);
    const later = await program({ applicationStart: minuteFromNow(2), applicationEnd: minuteFromNow(10) });
    const res = await apply(later.id, member.cookie);
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'OUTSIDE_WINDOW');
  });
});

describe('신청 취소·내역', { skip }, () => {
  test('취소: 행은 남고 취소 완료·취소 시각, 인원 감소, 다시 신청하면 새 예약번호', async () => {
    const p = await program({ capacity: 1 });
    const member = await api.loginAs('USER');
    const first = (await apply(p.id, member.cookie)).body;
    const cancelled = await api.call('POST', `/program-applications/${first.id}/cancel`, { cookie: member.cookie });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.status, '취소 완료');
    assert.ok(cancelled.body.cancelledAt);
    assert.equal(cancelled.body.displayNumber, first.displayNumber, '번호 유지');
    assert.equal((await api.call('GET', `/programs/${p.id}`)).body.applicantCount, 0);

    const again = await apply(p.id, member.cookie);
    assert.equal(again.status, 201, '정원 1명이어도 취소 후 다시 신청 가능');
    assert.notEqual(again.body.displayNumber, first.displayNumber);
    const [[{ n }]] = await db.query('SELECT COUNT(*) AS n FROM program_application WHERE program_id = ?', [p.id]);
    assert.equal(n, 2, '취소 기록도 보존');
  });

  test('남의 신청은 404, 두 번 취소하면 409', async () => {
    const p = await program();
    const owner = await api.loginAs('USER');
    const other = await api.loginAs('USER');
    const enrollment = (await apply(p.id, owner.cookie)).body;
    assert.equal((await api.call('POST', `/program-applications/${enrollment.id}/cancel`, { cookie: other.cookie })).status, 404);
    await api.call('POST', `/program-applications/${enrollment.id}/cancel`, { cookie: owner.cookie });
    const twice = await api.call('POST', `/program-applications/${enrollment.id}/cancel`, { cookie: owner.cookie });
    assert.equal(twice.status, 409);
    assert.equal(twice.body.error.code, 'CANNOT_CANCEL');
  });

  test('첫 수업이 시작되면 수강 중 → 취소 불가, 운영이 끝나면 수강 종료', async () => {
    const p = await program();
    const member = await api.loginAs('USER');
    const enrollment = (await apply(p.id, member.cookie)).body;
    // 매일 00:00 수업, 일주일 전 시작 → 이미 수업 시작
    await db.query("UPDATE program SET start_date = ?, start_time = '00:00', end_time = '00:30' WHERE id = ?", [dayFromNow(-7), p.id]);
    await db.query('DELETE FROM program_weekday WHERE program_id = ?', [p.id]);
    for (const day of [0, 1, 2, 3, 4, 5, 6]) await db.query('INSERT INTO program_weekday VALUES (?, ?)', [p.id, day]);
    const mine = await api.call('GET', '/me/program-applications', { cookie: member.cookie });
    assert.equal(mine.body.items[0].status, '수강 중');
    assert.equal(mine.body.items[0].canCancel, false);
    const res = await api.call('POST', `/program-applications/${enrollment.id}/cancel`, { cookie: member.cookie });
    assert.equal(res.status, 409);
    assert.match(res.body.error.message, /첫 수업/);

    await db.query('UPDATE program SET end_date = ? WHERE id = ?', [dayFromNow(-1), p.id]);
    assert.equal((await api.call('GET', '/me/program-applications', { cookie: member.cookie })).body.items[0].status, '수강 종료');
  });

  test('내 신청 목록: 내 것만, 진행 중/취소 필터', async () => {
    const member = await api.loginAs('USER');
    const other = await api.loginAs('USER');
    const p1 = await program({ name: '목록A' });
    const p2 = await program({ name: '목록B' });
    const a = (await apply(p1.id, member.cookie)).body;
    await apply(p2.id, member.cookie);
    await apply(p1.id, other.cookie);
    await api.call('POST', `/program-applications/${a.id}/cancel`, { cookie: member.cookie });
    const all = await api.call('GET', '/me/program-applications', { cookie: member.cookie });
    assert.deepEqual(all.body.items.map(x => x.programName).sort(), ['목록A', '목록B']);
    assert.deepEqual((await api.call('GET', '/me/program-applications?status=active', { cookie: member.cookie })).body.items.map(x => x.programName), ['목록B']);
    assert.deepEqual((await api.call('GET', '/me/program-applications?status=cancelled', { cookie: member.cookie })).body.items.map(x => x.programName), ['목록A']);
    assert.ok(all.body.items.every(x => !x.member), '본인 목록에는 회원 정보 객체 없음');
  });
});

describe('운영자 신청자 목록', { skip }, () => {
  test('본인 센터만, 이름·전화번호만 제공, 상태 필터', async () => {
    const p = await program();
    const member = await api.loginAs('USER', '김신청');
    const enrollment = (await apply(p.id, member.cookie)).body;
    await apply(p.id, (await api.loginAs('USER', '이신청')).cookie);
    await api.call('POST', `/program-applications/${enrollment.id}/cancel`, { cookie: member.cookie });

    const res = await api.call('GET', `/operator/programs/${p.id}/applications`, { cookie: operator.cookie });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.items.map(x => x.member.displayName), ['김신청', '이신청']);
    assert.deepEqual(Object.keys(res.body.items[0].member).sort(), ['displayName', 'phone']);
    assert.equal(res.body.items[0].member.phone, '010-1234-5678');
    assert.ok(!JSON.stringify(res.body).includes('example.invalid'), '이메일은 제공하지 않음');
    assert.deepEqual((await api.call('GET', `/operator/programs/${p.id}/applications?status=active`, { cookie: operator.cookie })).body.items.map(x => x.member.displayName), ['이신청']);

    const otherOperator = await api.loginAs('CENTER_OPERATOR');
    assert.equal((await api.call('GET', `/operator/programs/${p.id}/applications`, { cookie: otherOperator.cookie })).status, 403);
    assert.equal((await api.call('GET', `/operator/programs/${p.id}/applications`, { cookie: member.cookie })).status, 403);
  });
});
