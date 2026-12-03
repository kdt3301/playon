import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createTestDb } from './helpers/testDb.js';
import { startServer } from './helpers/api.js';
import { koreaToday, toKoreaMinute } from '../src/programs/rules.js';

// 상담 API + 나의 예약 현황 통합 테스트 (로컬 MySQL playon_test_consultations)
const { db, skip } = await createTestDb('consultations');
let api, operator, centerId;

const DAY = 86400000;
const dayFromNow = n => koreaToday(new Date(Date.now() + n * DAY));
const minuteFromNow = days => toKoreaMinute(new Date(Date.now() + days * DAY));
const todayNumber = () => koreaToday().replaceAll('-', '');

before(async () => {
  if (skip) return;
  api = await startServer(db);
  operator = await api.loginAs('CENTER_OPERATOR');
  centerId = `sc-${randomUUID().slice(0, 8)}`;
  await db.query("INSERT INTO center (id, name, address, operating_hours) VALUES (?, '상담센터', '주소', '06:00 ~ 23:00')", [centerId]);
  await db.query("INSERT INTO center_sport VALUES (?, '필라테스')", [centerId]);
  await db.query('INSERT INTO center_operator (id, user_id, center_id, granted_by) VALUES (?, ?, ?, ?)', [randomUUID(), operator.id, centerId, operator.id]);
});
after(async () => { if (skip) return; await api.close(); await db.end(); });

async function program(overrides = {}) {
  const res = await api.call('POST', '/programs', {
    cookie: operator.cookie,
    body: {
      centerId, name: '1:1 필라테스', sport: '필라테스', description: '소개', fee: 80000, capacity: 3, applicationType: 'consultation',
      startDate: dayFromNow(14), endDate: dayFromNow(60), weekdays: [2, 4], startTime: '19:00', endTime: '20:00',
      applicationStart: minuteFromNow(-1), applicationEnd: minuteFromNow(10), ...overrides,
    },
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  await db.query("UPDATE program SET visibility = 'PUBLIC' WHERE id = ?", [res.body.id]);
  return res.body;
}
const FORM = { contact: '010-2222-3333', consultationMethod: '전화 상담', preferredContactTime: '평일 저녁', message: '초보입니다', consent: true };
const request = (programId, cookie, body = FORM) => api.call('POST', `/programs/${programId}/consultations`, { cookie, body });
const operatorList = async query => (await api.call('GET', `/operator/consultations${query || ''}`, { cookie: operator.cookie })).body.items;
const setStatus = (id, status, extra = {}) => api.call('PATCH', `/operator/consultations/${id}`, { cookie: operator.cookie, body: { status, ...extra } });

describe('상담 신청', { skip }, () => {
  test('신청 성공: S-오늘-번호, 상담 접수, 회원 응답에는 메모 없음', async () => {
    const p = await program();
    const member = await api.loginAs('USER');
    const res = await request(p.id, member.cookie);
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.match(res.body.displayNumber, new RegExp(`^S-${todayNumber()}-\\d{4}$`));
    assert.equal(res.body.status, '상담 접수');
    assert.equal(res.body.consultationMethod, '전화 상담');
    assert.equal(res.body.canCancel, true);
    assert.equal(res.body.canConfirm, false);
    assert.ok(!('memo' in res.body) && !('history' in res.body));
  });

  test('입력 검사·대상 확인: 연락처·동의 400, 즉시 신청 프로그램 409, 중복 409, 운영자 가능, 관리자 403', async () => {
    const p = await program();
    const member = await api.loginAs('USER');
    const bad = await request(p.id, member.cookie, { ...FORM, contact: '12345', consent: false, consultationMethod: '화상' });
    assert.equal(bad.status, 400);
    assert.deepEqual(Object.keys(bad.body.error.fieldErrors).sort(), ['consent', 'consultationMethod', 'contact']);
    const direct = await program({ applicationType: 'direct' });
    assert.equal((await request(direct.id, member.cookie)).body.error.code, 'DIRECT_APPLICATION');
    assert.equal((await request(p.id, member.cookie)).status, 201);
    assert.equal((await request(p.id, member.cookie)).body.error.code, 'CONSULTATION_IN_PROGRESS');
    assert.equal((await request(p.id, operator.cookie)).status, 201);
    assert.equal((await request(p.id, (await api.loginAs('ADMIN')).cookie)).status, 403);
  });
});

describe('운영자 처리', { skip }, () => {
  test('상태 변경·메모, 기록(history) 쌓임, 수강 확정은 운영자가 못 함, 회원에겐 메모 숨김', async () => {
    const p = await program();
    const member = await api.loginAs('USER', '최상담');
    const c = (await request(p.id, member.cookie)).body;
    const progress = await setStatus(c.id, '상담 진행 중', { memo: '내일 통화 예정' });
    assert.equal(progress.status, 200);
    assert.equal(progress.body.memo, '내일 통화 예정');
    assert.equal(progress.body.memberName, '최상담');
    assert.deepEqual(progress.body.history.map(h => h.status), ['상담 접수', '상담 진행 중']);
    assert.equal((await setStatus(c.id, 'CONFIRMED')).body.error.code, 'INVALID_TRANSITION');
    assert.equal((await setStatus(c.id, 'RECEIVED')).body.error.code, 'INVALID_TRANSITION', '되돌리기 불가');

    const listed = (await operatorList(`?programId=${p.id}`))[0];
    assert.equal(listed.contact, '010-2222-3333');
    const mine = (await api.call('GET', '/me/consultations', { cookie: member.cookie })).body.items[0];
    assert.equal(mine.status, '상담 진행 중');
    assert.ok(!('memo' in mine));

    const other = await api.loginAs('CENTER_OPERATOR');
    assert.equal((await api.call('PATCH', `/operator/consultations/${c.id}`, { cookie: other.cookie, body: { status: 'COMPLETED' } })).status, 403);
    assert.equal((await api.call('GET', '/operator/consultations', { cookie: other.cookie })).body.items.length, 0);
  });
});

describe('수강 확정', { skip }, () => {
  test('상담 완료 후 본인 동의 → 수강 신청 생성(C-번호, source=CONSULTATION), 상담은 수강 확정', async () => {
    const p = await program();
    const member = await api.loginAs('USER');
    const c = (await request(p.id, member.cookie)).body;
    const early = await api.call('POST', `/consultations/${c.id}/confirm`, { cookie: member.cookie });
    assert.equal(early.body.error.code, 'CANNOT_CONFIRM', '완료 전에는 불가');
    await setStatus(c.id, 'COMPLETED');
    assert.equal((await api.call('POST', `/consultations/${c.id}/confirm`, { cookie: (await api.loginAs('USER')).cookie })).status, 404, '남의 상담');

    const res = await api.call('POST', `/consultations/${c.id}/confirm`, { cookie: member.cookie });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.match(res.body.enrollment.displayNumber, /^C-/);
    assert.equal(res.body.enrollment.status, '신청 완료');
    assert.equal(res.body.consultation.status, '수강 확정');
    assert.equal(res.body.consultation.confirmedApplicationId, res.body.enrollment.id);
    const [[app]] = await db.query('SELECT source FROM program_application WHERE id = ?', [res.body.enrollment.id]);
    assert.equal(app.source, 'CONSULTATION');
    assert.equal((await api.call('GET', `/programs/${p.id}`)).body.applicantCount, 1);
    assert.equal((await api.call('POST', `/consultations/${c.id}/confirm`, { cookie: member.cookie })).body.error.code, 'CANNOT_CONFIRM', '두 번 확정 불가');
    assert.deepEqual((await operatorList(`?programId=${p.id}`))[0].history.map(h => h.statusCode), ['RECEIVED', 'COMPLETED', 'CONFIRMED']);
  });

  test('정원이 차 있으면 확정 409, 상담은 상담 완료 그대로', async () => {
    const p = await program({ capacity: 1 });
    const a = await api.loginAs('USER');
    const b = await api.loginAs('USER');
    const ca = (await request(p.id, a.cookie)).body;
    const cb = (await request(p.id, b.cookie)).body;
    await setStatus(ca.id, 'COMPLETED');
    await setStatus(cb.id, 'COMPLETED');
    assert.equal((await api.call('POST', `/consultations/${ca.id}/confirm`, { cookie: a.cookie })).status, 201);
    const full = await api.call('POST', `/consultations/${cb.id}/confirm`, { cookie: b.cookie });
    assert.equal(full.status, 409);
    assert.equal(full.body.error.code, 'CAPACITY_EXCEEDED');
    const [[row]] = await db.query('SELECT status, confirmed_application_id FROM consultation WHERE id = ?', [cb.id]);
    assert.deepEqual([row.status, row.confirmed_application_id], ['COMPLETED', null], '트랜잭션이 되돌려져 상담 상태 유지');
  });
});

describe('상담 취소', { skip }, () => {
  test('회원 취소: 상담 취소 + 취소 시각, 두 번 409, 취소 후 새 상담 가능 / 운영자가 취소하면 확정 불가', async () => {
    const p = await program();
    const member = await api.loginAs('USER');
    const c = (await request(p.id, member.cookie)).body;
    const cancelled = await api.call('POST', `/consultations/${c.id}/cancel`, { cookie: member.cookie });
    assert.equal(cancelled.body.status, '상담 취소');
    assert.ok(cancelled.body.cancelledAt);
    assert.equal((await api.call('POST', `/consultations/${c.id}/cancel`, { cookie: member.cookie })).body.error.code, 'CANNOT_CANCEL');
    const again = await request(p.id, member.cookie);
    assert.equal(again.status, 201);
    assert.notEqual(again.body.displayNumber, c.displayNumber);

    await setStatus(again.body.id, 'CANCELLED');
    assert.equal((await setStatus(again.body.id, 'COMPLETED')).body.error.code, 'CONSULTATION_CLOSED');
    assert.equal((await api.call('POST', `/consultations/${again.body.id}/confirm`, { cookie: member.cookie })).body.error.code, 'CANNOT_CONFIRM');
    assert.deepEqual((await api.call('GET', '/me/consultations?status=active', { cookie: member.cookie })).body.items, []);
  });
});

describe('나의 예약 현황', { skip }, () => {
  test('수강 + 대관 + 상담을 한 목록으로, 예약번호로 하나 조회, 남의 예약 404', async () => {
    const member = await api.loginAs('USER');
    const direct = await program({ applicationType: 'direct', name: '그룹 필라테스' });
    const enrollment = (await api.call('POST', `/programs/${direct.id}/applications`, { cookie: member.cookie })).body;
    const consult = await program({ name: '개인 레슨' });
    const consultation = (await request(consult.id, member.cookie)).body;
    const facility = (await api.call('POST', '/facilities', {
      cookie: operator.cookie,
      body: { centerId, name: '필라테스룸', type: '룸', description: '설명', rules: '안내', hourlyFee: 10000, weekdays: [0, 1, 2, 3, 4, 5, 6], openTime: '09:00', closeTime: '21:00', slotMinutes: 60 },
    })).body;
    await db.query("UPDATE facility SET visibility = 'PUBLIC' WHERE id = ?", [facility.id]);
    const booking = (await api.call('POST', `/facilities/${facility.id}/reservations`, { cookie: member.cookie, body: { date: dayFromNow(2), startTime: '10:00', endTime: '11:00' } })).body;

    const list = (await api.call('GET', '/me/reservations', { cookie: member.cookie })).body;
    assert.equal(list.total, 3);
    assert.deepEqual(list.items.map(x => x.kind).sort(), ['대관', '상담', '수강']);
    assert.deepEqual(list.items.map(x => x.name).sort(), ['개인 레슨', '그룹 필라테스', '필라테스룸']);
    assert.ok(list.items.every(x => x.date && x.time && x.displayNumber));

    for (const key of [enrollment.displayNumber, booking.displayNumber, consultation.displayNumber, consultation.id]) {
      const one = await api.call('GET', `/me/reservations/${key}`, { cookie: member.cookie });
      assert.equal(one.status, 200, key);
    }
    assert.equal((await api.call('GET', `/me/reservations/${booking.displayNumber}`, { cookie: (await api.loginAs('USER')).cookie })).status, 404);
  });
});
