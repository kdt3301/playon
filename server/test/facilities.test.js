import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createTestDb } from './helpers/testDb.js';
import { startServer } from './helpers/api.js';
import { koreaToday, toKoreaMinute } from '../src/programs/rules.js';

// 시설·대관 예약 API 통합 테스트 (로컬 MySQL playon_test_facilities)
const { db, skip } = await createTestDb('facilities');
let api, operator, centerId;

const DAY = 86400000;
const dayFromNow = n => koreaToday(new Date(Date.now() + n * DAY));
const todayNumber = () => koreaToday().replaceAll('-', '');
const DATE = dayFromNow(3);

before(async () => {
  if (skip) return;
  api = await startServer(db);
  operator = await api.loginAs('CENTER_OPERATOR');
  centerId = `fc-${randomUUID().slice(0, 8)}`;
  await db.query("INSERT INTO center (id, name, address, operating_hours) VALUES (?, '시설센터', '주소', '06:00 ~ 23:00')", [centerId]);
  await db.query("INSERT INTO center_sport VALUES (?, '배드민턴')", [centerId]);
  await db.query('INSERT INTO center_operator (id, user_id, center_id, granted_by) VALUES (?, ?, ?, ?)', [randomUUID(), operator.id, centerId, operator.id]);
});
after(async () => { if (skip) return; await api.close(); await db.end(); });

const BASE = {
  name: '배드민턴 코트 A', type: '코트', description: '실내 코트', rules: '실내화 필수', location: '2층',
  maxCapacity: 4, hourlyFee: 20000, weekdays: [0, 1, 2, 3, 4, 5, 6], openTime: '09:00', closeTime: '21:00', slotMinutes: 60,
};
// 시설 하나 만들기 (등록은 비공개라 SQL로 공개 처리)
async function facility(overrides = {}, { publish = true } = {}) {
  const res = await api.call('POST', '/facilities', { cookie: operator.cookie, body: { centerId, ...BASE, ...overrides } });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  if (publish) await db.query("UPDATE facility SET visibility = 'PUBLIC' WHERE id = ?", [res.body.id]);
  return res.body;
}
const reserve = (id, cookie, startTime, endTime, date = DATE) => api.call('POST', `/facilities/${id}/reservations`, { cookie, body: { date, startTime, endTime } });
const slotsOf = async (id, date = DATE) => (await api.call('GET', `/facilities/${id}/slots?date=${date}`)).body.slots;
const slotAt = (slots, time) => slots.find(s => s.startTime === time);

describe('시설 등록·수정', { skip }, () => {
  test('등록하면 비공개: 운영자 목록에는 보이고 공개 상세는 404', async () => {
    const f = await facility({}, { publish: false });
    assert.equal(f.managementStatus, 'INACTIVE');
    assert.equal(f.visibility, 'PRIVATE');
    assert.deepEqual(f.weekdays, [0, 1, 2, 3, 4, 5, 6]);
    assert.equal((await api.call('GET', `/facilities/${f.id}`)).status, 404);
    const mine = await api.call('GET', '/operator/facilities', { cookie: operator.cookie });
    assert.ok(mine.body.items.some(x => x.id === f.id));
  });

  test('입력 검사: 예약 단위·시간·비공개 전환, 남의 센터 403, 회원 403', async () => {
    const bad = await api.call('POST', '/facilities', { cookie: operator.cookie, body: { centerId, ...BASE, slotMinutes: 45, openTime: '21:00', closeTime: '09:00', name: '' } });
    assert.equal(bad.status, 400);
    assert.deepEqual(Object.keys(bad.body.error.fieldErrors).sort(), ['closeTime', 'name', 'slotMinutes']);
    const inactive = await api.call('POST', '/facilities', { cookie: operator.cookie, body: { centerId, ...BASE, managementStatus: 'INACTIVE' } });
    assert.equal(inactive.status, 400);
    const other = await api.loginAs('CENTER_OPERATOR');
    assert.equal((await api.call('POST', '/facilities', { cookie: other.cookie, body: { centerId, ...BASE } })).status, 403);
    assert.equal((await api.call('POST', '/facilities', { cookie: (await api.loginAs('USER')).cookie, body: { centerId, ...BASE } })).status, 403);
  });

  test('수정: 이름 변경 + 감사 로그, 남은 예약이 운영 시간 밖으로 밀려나면 409', async () => {
    const f = await facility();
    await reserve(f.id, (await api.loginAs('USER')).cookie, '09:00', '10:00');
    const renamed = await api.call('PATCH', `/facilities/${f.id}`, { cookie: operator.cookie, body: { name: '코트 B', version: f.version } });
    assert.equal(renamed.status, 200);
    assert.equal(renamed.body.name, '코트 B');
    const [[audit]] = await db.query("SELECT * FROM approval_audit WHERE kind = 'FACILITY' AND target_id = ? AND action = 'FACILITY_UPDATED'", [f.id]);
    assert.ok(audit);

    const conflict = await api.call('PATCH', `/facilities/${f.id}`, { cookie: operator.cookie, body: { openTime: '11:00' } });
    assert.equal(conflict.status, 409);
    assert.equal(conflict.body.error.code, 'RESERVATION_CONFLICT');
    const stale = await api.call('PATCH', `/facilities/${f.id}`, { cookie: operator.cookie, body: { name: 'C', version: f.version } });
    assert.equal(stale.body.error.code, 'STALE_VERSION');
    const otherCenter = await api.call('PATCH', `/facilities/${f.id}`, { cookie: operator.cookie, body: { centerId: 'other' } });
    assert.equal(otherCenter.status, 400);
  });

  test('버그 수정: 오늘 이미 끝난 예약은 운영 시간 변경을 막지 않음', async t => {
    if (Number(toKoreaMinute(new Date()).slice(11, 13)) < 1) return t.skip('한국 시간 00시대에는 확인 불가');
    const f = await facility({ openTime: '00:00', closeTime: '24:00', slotMinutes: 30 });
    const member = await api.loginAs('USER');
    // 오늘 00:00~00:30 (이미 끝난) 예약을 직접 넣어 둠
    await db.query(
      "INSERT INTO facility_reservation (id, user_id, facility_id, display_number, reservation_date, start_time, end_time, estimated_fee) VALUES (?, ?, ?, ?, ?, '00:00', '00:30', 0)",
      [randomUUID(), member.id, f.id, `F-L-${String(Date.now()).slice(-8)}`, koreaToday()],
    );
    const res = await api.call('PATCH', `/facilities/${f.id}`, { cookie: operator.cookie, body: { openTime: '06:00' } });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.openTime, '06:00');
  });
});

describe('예약 가능 시간·예약', { skip }, () => {
  test('시간칸: 09~21시 60분 단위 12칸, 지난 날짜는 모두 지난 시간', async () => {
    const f = await facility();
    const slots = await slotsOf(f.id);
    assert.equal(slots.length, 12);
    assert.deepEqual([slots[0].startTime, slots[0].endTime], ['09:00', '10:00']);
    assert.ok(slots.every(s => s.reasonCode === 'AVAILABLE' && s.label === '예약 가능'));
    assert.ok((await slotsOf(f.id, dayFromNow(-1))).every(s => s.reasonCode === 'PAST'));
    const quote = await api.call('GET', `/facilities/${f.id}/quote?date=${DATE}&startTime=10:00&endTime=12:00`);
    assert.deepEqual([quote.body.available, quote.body.estimatedFee], [true, 40000]);
  });

  test('기간별 시간칸: 날짜마다 같은 결과, 예약 반영, 42일 초과 400', async () => {
    const f = await facility();
    await reserve(f.id, (await api.loginAs('USER')).cookie, '10:00', '11:00');
    const res = await api.call('GET', `/facilities/${f.id}/slots-range?from=${dayFromNow(2)}&to=${dayFromNow(4)}`);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.deepEqual(Object.keys(res.body.days), [dayFromNow(2), dayFromNow(3), dayFromNow(4)]);
    assert.deepEqual(res.body.days[DATE], await slotsOf(f.id), '하루 조회(/slots)와 같은 결과');
    assert.equal(slotAt(res.body.days[DATE], '10:00').reasonCode, 'BOOKED');
    assert.equal(slotAt(res.body.days[dayFromNow(2)], '10:00').reasonCode, 'AVAILABLE');
    assert.equal((await api.call('GET', `/facilities/${f.id}/slots-range?from=${dayFromNow(0)}&to=${dayFromNow(50)}`)).status, 400);
  });

  test('예약 성공: F-오늘-번호, 예상 이용료 = 시간당 × 시간, 예약 확정, 시간칸이 예약 완료로', async () => {
    const f = await facility();
    const member = await api.loginAs('USER');
    const res = await reserve(f.id, member.cookie, '10:00', '12:00');
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.match(res.body.displayNumber, new RegExp(`^F-${todayNumber()}-\\d{4}$`));
    assert.equal(res.body.estimatedFee, 40000);
    assert.equal(res.body.status, '예약 확정');
    assert.equal(res.body.time, '10:00 ~ 12:00');
    assert.equal(res.body.canCancel, true);
    const slots = await slotsOf(f.id);
    assert.equal(slotAt(slots, '10:00').reasonCode, 'BOOKED');
    assert.equal(slotAt(slots, '11:00').reasonCode, 'BOOKED');
    assert.equal(slotAt(slots, '12:00').reasonCode, 'AVAILABLE');
  });

  test('겹치면 409 TIME_CONFLICT, 끝나는 시각에 바로 이어서는 가능, 단위가 안 맞으면 400', async () => {
    const f = await facility();
    await reserve(f.id, (await api.loginAs('USER')).cookie, '10:00', '12:00');
    const other = await api.loginAs('USER');
    const overlap = await reserve(f.id, other.cookie, '11:00', '13:00');
    assert.equal(overlap.status, 409);
    assert.equal(overlap.body.error.code, 'TIME_CONFLICT');
    assert.equal((await reserve(f.id, other.cookie, '12:00', '13:00')).status, 201, '[10,12) 와 [12,13) 은 겹치지 않음');
    assert.equal((await reserve(f.id, other.cookie, '13:30', '14:30')).status, 400);
    assert.equal((await reserve(f.id, other.cookie, '20:00', '22:00')).status, 400, '운영 종료 이후');
  });

  test('권한 및 공개 검증: 비로그인 401, 운영자 예약 가능, 관리자 403 / 비공개 시설 404', async () => {
    const f = await facility();
    assert.equal((await reserve(f.id, undefined, '10:00', '11:00')).status, 401);
    assert.equal((await reserve(f.id, operator.cookie, '10:00', '11:00')).status, 201);
    assert.equal((await reserve(f.id, (await api.loginAs('ADMIN')).cookie, '11:00', '12:00')).status, 403);
    const hidden = await facility({}, { publish: false });
    assert.equal((await reserve(hidden.id, (await api.loginAs('USER')).cookie, '10:00', '11:00')).status, 404);
  });

  test('운영자 직접 시설 활성화/비활성화 즉시 전환: 비활성화 시 공개 목록 즉시 숨김', async () => {
    const f = await facility({ name: '즉시전환 코트' }, { publish: false });
    assert.equal((await api.call('GET', `/facilities/${f.id}`)).status, 404);

    // 운영자 직접 활성화
    const activated = await api.call('PATCH', `/facilities/${f.id}/visibility`, { cookie: operator.cookie, body: { public: true } });
    assert.equal(activated.status, 200);
    assert.equal(activated.body.publicVisible, true);
    assert.equal((await api.call('GET', `/facilities/${f.id}`)).status, 200);

    // 운영자 직접 비활성화 → 공개 목록·상세에서 즉시 숨김
    const deactivated = await api.call('PATCH', `/facilities/${f.id}/visibility`, { cookie: operator.cookie, body: { public: false } });
    assert.equal(deactivated.status, 200);
    assert.equal(deactivated.body.publicVisible, false);
    assert.equal((await api.call('GET', `/facilities/${f.id}`)).status, 404);
  });

  test('⭐ 동시성: 같은 시간에 5명이 동시에 예약해도 1명만 성공', async () => {
    const f = await facility();
    const members = await Promise.all([1, 2, 3, 4, 5].map(() => api.loginAs('USER')));
    const results = await Promise.all(members.map(m => reserve(f.id, m.cookie, '15:00', '17:00')));
    assert.deepEqual(results.map(r => r.status).sort(), [201, 409, 409, 409, 409]);
    const [[{ n }]] = await db.query("SELECT COUNT(*) AS n FROM facility_reservation WHERE facility_id = ? AND reservation_status = 'CONFIRMED'", [f.id]);
    assert.equal(n, 1);
  });

  test('예약 접수 중단(PAUSED): 시간칸 비어 있고 예약 409', async () => {
    const f = await facility();
    const paused = await api.call('PATCH', `/facilities/${f.id}`, { cookie: operator.cookie, body: { managementStatus: 'PAUSED' } });
    assert.equal(paused.body.managementStatus, 'PAUSED');
    assert.deepEqual(await slotsOf(f.id), []);
    const res = await reserve(f.id, (await api.loginAs('USER')).cookie, '10:00', '11:00');
    assert.equal(res.body.error.code, 'BOOKING_PAUSED');
  });

  test('센터 임시 휴관이면 CENTER_CLOSED', async () => {
    const f = await facility();
    await db.query("UPDATE center SET business_status = 'TEMPORARILY_CLOSED' WHERE id = ?", [centerId]);
    try {
      assert.ok((await slotsOf(f.id)).every(s => s.reasonCode === 'CENTER_CLOSED'));
      assert.equal((await reserve(f.id, (await api.loginAs('USER')).cookie, '10:00', '11:00')).body.error.code, 'CENTER_CLOSED');
    } finally {
      await db.query("UPDATE center SET business_status = 'OPEN' WHERE id = ?", [centerId]);
    }
  });
});

describe('예약 변경·취소', { skip }, () => {
  test('변경: 예약번호 유지, 이용료 다시 계산, 내 예약 시간과 겹쳐도 가능, 남의 예약과 겹치면 409', async () => {
    const f = await facility();
    const member = await api.loginAs('USER');
    const mine = (await reserve(f.id, member.cookie, '10:00', '11:00')).body;
    await reserve(f.id, (await api.loginAs('USER')).cookie, '14:00', '15:00');

    const changed = await api.call('PATCH', `/facility-reservations/${mine.id}`, { cookie: member.cookie, body: { date: DATE, startTime: '10:00', endTime: '12:00', version: mine.version } });
    assert.equal(changed.status, 200, JSON.stringify(changed.body));
    assert.equal(changed.body.displayNumber, mine.displayNumber);
    assert.equal(changed.body.estimatedFee, 40000);
    const clash = await api.call('PATCH', `/facility-reservations/${mine.id}`, { cookie: member.cookie, body: { date: DATE, startTime: '13:00', endTime: '15:00' } });
    assert.equal(clash.body.error.code, 'TIME_CONFLICT');
    const slots = (await api.call('GET', `/me/facility-reservations/${mine.id}/slots?date=${DATE}`, { cookie: member.cookie })).body.slots;
    assert.equal(slotAt(slots, '10:00').reasonCode, 'AVAILABLE', '변경 화면에서는 내 예약 시간이 비어 있음');
    assert.equal(slotAt(slots, '14:00').reasonCode, 'BOOKED');
  });

  test('변경용 견적: 내 예약 시간은 비어 있는 것으로 계산, 남의 예약과 겹치면 불가, 남의 예약 404', async () => {
    const f = await facility();
    const member = await api.loginAs('USER');
    const mine = (await reserve(f.id, member.cookie, '10:00', '11:00')).body;
    await reserve(f.id, (await api.loginAs('USER')).cookie, '14:00', '15:00');
    const quote = q => api.call('GET', `/me/facility-reservations/${mine.id}/quote?date=${DATE}&${q}`, { cookie: member.cookie });
    assert.deepEqual((await quote('startTime=10:00&endTime=12:00')).body, { available: true, errors: {}, estimatedFee: 40000 });
    const clash = (await quote('startTime=13:00&endTime=15:00')).body;
    assert.equal(clash.available, false);
    assert.ok(clash.errors.availability);
    assert.equal((await api.call('GET', `/me/facility-reservations/${mine.id}/quote?date=${DATE}&startTime=10:00&endTime=11:00`, { cookie: (await api.loginAs('USER')).cookie })).status, 404);
  });

  test('취소: 행은 남고 예약 취소, 그 시간에 다시 예약 가능, 남의 예약 404, 두 번 취소 409', async () => {
    const f = await facility();
    const member = await api.loginAs('USER');
    const mine = (await reserve(f.id, member.cookie, '10:00', '11:00')).body;
    assert.equal((await api.call('POST', `/facility-reservations/${mine.id}/cancel`, { cookie: (await api.loginAs('USER')).cookie })).status, 404);
    const cancelled = await api.call('POST', `/facility-reservations/${mine.id}/cancel`, { cookie: member.cookie });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.status, '예약 취소');
    assert.ok(cancelled.body.cancelledAt);
    assert.equal((await reserve(f.id, (await api.loginAs('USER')).cookie, '10:00', '11:00')).status, 201);
    const twice = await api.call('POST', `/facility-reservations/${mine.id}/cancel`, { cookie: member.cookie });
    assert.equal(twice.body.error.code, 'CANNOT_CANCEL');
  });

  test('이용 시작 1시간 전부터는 변경·취소 불가', async () => {
    const f = await facility();
    const member = await api.loginAs('USER');
    const mine = (await reserve(f.id, member.cookie, '10:00', '11:00')).body;
    // 예약 시간을 "지금부터 30분 뒤"로 옮겨 둠
    const [date, start] = toKoreaMinute(new Date(Date.now() + 30 * 60000)).split('T');
    await db.query("UPDATE facility_reservation SET reservation_date = ?, start_time = ?, end_time = '23:59:59' WHERE id = ?", [date, start, mine.id]);
    const list = (await api.call('GET', '/me/facility-reservations', { cookie: member.cookie })).body.items;
    assert.equal(list[0].canCancel, false);
    const cancel = await api.call('POST', `/facility-reservations/${mine.id}/cancel`, { cookie: member.cookie });
    assert.equal(cancel.status, 409);
    assert.match(cancel.body.error.message, /1시간 전/);
    const change = await api.call('PATCH', `/facility-reservations/${mine.id}`, { cookie: member.cookie, body: { date: DATE, startTime: '12:00', endTime: '13:00' } });
    assert.equal(change.body.error.code, 'CANNOT_CHANGE');
  });

  test('내 예약 목록: 내 것만, 진행 중/취소 필터', async () => {
    const f = await facility();
    const member = await api.loginAs('USER');
    const a = (await reserve(f.id, member.cookie, '09:00', '10:00')).body;
    await reserve(f.id, member.cookie, '11:00', '12:00');
    await reserve(f.id, (await api.loginAs('USER')).cookie, '13:00', '14:00');
    await api.call('POST', `/facility-reservations/${a.id}/cancel`, { cookie: member.cookie });
    const all = (await api.call('GET', '/me/facility-reservations', { cookie: member.cookie })).body.items;
    assert.equal(all.length, 2);
    assert.deepEqual((await api.call('GET', '/me/facility-reservations?status=active', { cookie: member.cookie })).body.items.map(x => x.startTime), ['11:00']);
    assert.deepEqual((await api.call('GET', '/me/facility-reservations?status=cancelled', { cookie: member.cookie })).body.items.map(x => x.startTime), ['09:00']);
  });

  test('센터 운영자(CENTER_OPERATOR): 이용 센터 등록 후 시설 예약·조회·변경·취소 전 과정 허용, 타인 센터 관리 및 관리자 예약은 403 유지', async () => {
    const f = await facility({ name: '운영자 예약 코트' });
    const guestOperator = await api.loginAs('CENTER_OPERATOR', '김운영자');

    // 1. 이용 센터 등록 및 등록 센터 한정 시설 조회
    const reg = await api.call('POST', '/me/registered-centers', { cookie: guestOperator.cookie, body: { centerId } });
    assert.equal(reg.status, 201, JSON.stringify(reg.body));
    const listed = await api.call('GET', '/facilities?registeredOnly=true&size=100', { cookie: guestOperator.cookie });
    assert.equal(listed.status, 200);
    assert.ok(listed.body.items.some(item => item.id === f.id));

    // 2. 시설 예약 생성
    const created = await reserve(f.id, guestOperator.cookie, '10:00', '11:00');
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.equal(created.body.status, '예약 확정');

    // 3. 내 시설 예약 / 통합 예약 목록 / 단건 예약번호 조회
    const myFac = await api.call('GET', '/me/facility-reservations', { cookie: guestOperator.cookie });
    assert.equal(myFac.status, 200);
    assert.ok(myFac.body.items.some(item => item.id === created.body.id));
    const myAll = await api.call('GET', '/me/reservations', { cookie: guestOperator.cookie });
    assert.equal(myAll.status, 200);
    assert.ok(myAll.body.items.some(item => item.id === created.body.id));
    const single = await api.call('GET', `/me/reservations/${encodeURIComponent(created.body.displayNumber)}`, { cookie: guestOperator.cookie });
    assert.equal(single.status, 200);
    assert.equal(single.body.id, created.body.id);

    // 4. 예약 변경용 슬롯·견적 조회 및 예약 변경
    const changeSlots = await api.call('GET', `/me/facility-reservations/${created.body.id}/slots?date=${DATE}`, { cookie: guestOperator.cookie });
    assert.equal(changeSlots.status, 200);
    assert.equal(slotAt(changeSlots.body.slots, '10:00').reasonCode, 'AVAILABLE');
    const changeQuote = await api.call('GET', `/me/facility-reservations/${created.body.id}/quote?date=${DATE}&startTime=11:00&endTime=13:00`, { cookie: guestOperator.cookie });
    assert.equal(changeQuote.status, 200);
    assert.equal(changeQuote.body.available, true);
    assert.equal(changeQuote.body.estimatedFee, 40000);
    const updated = await api.call('PATCH', `/facility-reservations/${created.body.id}`, { cookie: guestOperator.cookie, body: { date: DATE, startTime: '11:00', endTime: '13:00', version: created.body.version } });
    assert.equal(updated.status, 200, JSON.stringify(updated.body));
    assert.equal(updated.body.time, '11:00 ~ 13:00');
    assert.equal(updated.body.estimatedFee, 40000);

    // 5. 예약 취소
    const cancelled = await api.call('POST', `/facility-reservations/${created.body.id}/cancel`, { cookie: guestOperator.cookie });
    assert.equal(cancelled.status, 200, JSON.stringify(cancelled.body));
    assert.equal(cancelled.body.status, '예약 취소');
    assert.ok(cancelled.body.cancelledAt);

    // 6. 타인 센터 시설 관리(수정/비공개) 및 관리자(ADMIN) 회원 예약 조회는 여전히 403
    assert.equal((await api.call('PATCH', `/facilities/${f.id}/visibility`, { cookie: guestOperator.cookie, body: { public: false } })).status, 403);
    const admin = await api.loginAs('ADMIN');
    assert.equal((await api.call('GET', '/me/facility-reservations', { cookie: admin.cookie })).status, 403);
    assert.equal((await reserve(f.id, admin.cookie, '14:00', '15:00')).status, 403);
  });
});

describe('운영자 차단·예약자 목록, 관리자 제한', { skip }, () => {
  test('차단: 예약된 시간은 차단 불가, 차단하면 회원 예약 409, 해제하면 다시 예약 가능', async () => {
    const f = await facility();
    await reserve(f.id, (await api.loginAs('USER')).cookie, '10:00', '11:00');
    const blockPath = `/operator/facilities/${f.id}/blocks`;
    const onBooked = await api.call('POST', blockPath, { cookie: operator.cookie, body: { date: DATE, startTime: '10:00', endTime: '12:00' } });
    assert.equal(onBooked.body.error.code, 'TIME_CONFLICT');
    const block = await api.call('POST', blockPath, { cookie: operator.cookie, body: { date: DATE, startTime: '14:00', endTime: '16:00', reason: '시설 점검' } });
    assert.equal(block.status, 201);
    assert.equal(block.body.reason, '시설 점검');
    assert.equal(slotAt(await slotsOf(f.id), '15:00').reasonCode, 'BLOCKED');

    const member = await api.loginAs('USER');
    assert.equal((await reserve(f.id, member.cookie, '15:00', '16:00')).body.error.code, 'TIME_BLOCKED');
    const listed = await api.call('GET', blockPath, { cookie: operator.cookie });
    assert.deepEqual(listed.body.items.map(b => b.id), [block.body.id]);
    assert.equal((await api.call('DELETE', `${blockPath}/${block.body.id}`, { cookie: operator.cookie })).status, 200);
    assert.equal((await api.call('GET', blockPath, { cookie: operator.cookie })).body.items.length, 0);
    assert.equal((await reserve(f.id, member.cookie, '15:00', '16:00')).status, 201);
    const [[row]] = await db.query('SELECT deleted_at, deleted_by FROM facility_blocked_time WHERE id = ?', [block.body.id]);
    assert.ok(row.deleted_at && row.deleted_by, '해제 기록 보존');

    const other = await api.loginAs('CENTER_OPERATOR');
    assert.equal((await api.call('POST', blockPath, { cookie: other.cookie, body: { date: DATE, startTime: '18:00', endTime: '19:00' } })).status, 403);
  });

  test('예약자 목록: 본인 센터만, 이름·전화번호만', async () => {
    const f = await facility();
    await reserve(f.id, (await api.loginAs('USER', '박예약')).cookie, '10:00', '11:00');
    const res = await api.call('GET', `/operator/facilities/${f.id}/reservations`, { cookie: operator.cookie });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.items[0].member, { displayName: '박예약', phone: '010-1234-5678' });
    assert.equal((await api.call('GET', `/operator/facilities/${f.id}/reservations`, { cookie: (await api.loginAs('CENTER_OPERATOR')).cookie })).status, 403);
  });

  test('관리자 강제 제한: 공개 목록에서 사라지고, 해제하면 다시 공개 + 감사 로그', async () => {
    const f = await facility();
    const admin = await api.loginAs('ADMIN');
    const path = `/admin/facilities/${f.id}/restriction`;
    assert.equal((await api.call('PATCH', path, { cookie: admin.cookie, body: { restricted: true } })).status, 400, '사유 필수');
    const restricted = await api.call('PATCH', path, { cookie: admin.cookie, body: { restricted: true, reason: '안전 점검 필요' } });
    assert.equal(restricted.body.restricted, true);
    assert.equal((await api.call('GET', `/facilities/${f.id}`)).status, 404);
    assert.ok(!(await api.call('GET', `/facilities?centerId=${centerId}&size=100`)).body.items.some(x => x.id === f.id));
    await api.call('PATCH', path, { cookie: admin.cookie, body: { restricted: false, reason: '점검 완료' } });
    assert.equal((await api.call('GET', `/facilities/${f.id}`)).status, 200);
    const [audits] = await db.query("SELECT action FROM approval_audit WHERE kind = 'FACILITY' AND target_id = ? ORDER BY occurred_at", [f.id]);
    assert.deepEqual(audits.map(a => a.action), ['FORCE_RESTRICTED', 'RESTRICTION_LIFTED']);
    assert.equal((await api.call('PATCH', path, { cookie: operator.cookie, body: { restricted: true, reason: 'x' } })).status, 403);
  });
});
