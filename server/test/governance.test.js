import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createTestDb } from './helpers/testDb.js';
import { startServer } from './helpers/api.js';
import { koreaToday, toKoreaMinute } from '../src/programs/rules.js';

// 승인 요청·관리자 기능 통합 테스트 (로컬 MySQL playon_test_governance)
const { db, skip } = await createTestDb('governance');
let api, operator, admin;

const DAY = 86400000;
const dayFromNow = n => koreaToday(new Date(Date.now() + n * DAY));
const minuteFromNow = days => toKoreaMinute(new Date(Date.now() + days * DAY));

before(async () => {
  if (skip) return;
  api = await startServer(db);
  operator = await api.loginAs('CENTER_OPERATOR');
  admin = await api.loginAs('ADMIN', '관리자');
});
after(async () => { if (skip) return; await api.close(); await db.end(); });

// 운영자가 운영하는 새 센터 하나
async function center(owner = operator) {
  const id = `gc-${randomUUID().slice(0, 8)}`;
  await db.query("INSERT INTO center (id, name, address, operating_hours) VALUES (?, ?, '주소', '06:00 ~ 23:00')", [id, `센터${id.slice(3)}`]);
  await db.query("INSERT INTO center_sport VALUES (?, '요가')", [id]);
  await db.query('INSERT INTO center_operator (id, user_id, center_id, granted_by) VALUES (?, ?, ?, ?)', [randomUUID(), owner.id, id, owner.id]);
  return id;
}
async function program(centerId) {
  const res = await api.call('POST', '/programs', {
    cookie: operator.cookie,
    body: { centerId, name: '아침 요가', sport: '요가', description: '소개', fee: 30000, capacity: 5, startDate: dayFromNow(14), endDate: dayFromNow(60), weekdays: [1], startTime: '07:00', endTime: '08:00', applicationStart: minuteFromNow(-1), applicationEnd: minuteFromNow(10) },
  });
  assert.equal(res.status, 201);
  return res.body;
}
async function facility(centerId) {
  const res = await api.call('POST', '/facilities', {
    cookie: operator.cookie,
    body: { centerId, name: '요가룸', type: '룸', description: '설명', rules: '안내', hourlyFee: 10000, weekdays: [0, 1, 2, 3, 4, 5, 6], openTime: '09:00', closeTime: '21:00', slotMinutes: 60 },
  });
  assert.equal(res.status, 201);
  return res.body;
}
const ask = (body, cookie = operator.cookie) => api.call('POST', '/approval-requests', { cookie, body });
const review = (id, status, reason) => api.call('POST', `/admin/approval-requests/${id}/reviews`, { cookie: admin.cookie, body: { status, reason } });

describe('승인 요청: 프로그램·시설 공개 전환', { skip }, () => {
  test('비공개 프로그램 공개 요청 → 관리자 승인 → 공개, 감사 로그에 요청 ID', async () => {
    const c = await center();
    const p = await program(c);
    const req = await ask({ kind: 'program', id: p.id, public: true, reason: '모집 시작' });
    assert.equal(req.status, 201, JSON.stringify(req.body));
    assert.match(req.body.displayNumber, /^A-\d{4,}$/);
    assert.deepEqual([req.body.status, req.body.targetName, req.body.basePublic, req.body.desiredPublic], ['PENDING', '아침 요가', false, true]);
    assert.equal((await ask({ kind: 'program', id: p.id, public: true, reason: '또' })).body.error.code, 'REQUEST_PENDING');
    assert.equal((await api.call('GET', `/programs/${p.id}`)).status, 404, '승인 전에는 비공개');

    const approved = await review(req.body.id, 'APPROVED');
    assert.equal(approved.status, 200, JSON.stringify(approved.body));
    assert.equal(approved.body.status, 'APPROVED');
    assert.equal(approved.body.reviewerName, '관리자');
    assert.equal((await api.call('GET', `/programs/${p.id}`)).status, 200, '승인 후 공개');
    const [[audit]] = await db.query("SELECT action, request_id FROM approval_audit WHERE kind = 'PROGRAM' AND target_id = ? AND action = 'MADE_PUBLIC'", [p.id]);
    assert.equal(audit.request_id, req.body.id);
    assert.equal((await ask({ kind: 'program', id: p.id, public: true, reason: '다시' })).body.error.code, 'NO_CHANGE');
    assert.equal((await review(req.body.id, 'REJECTED', '늦음')).body.error.code, 'ALREADY_REVIEWED');
  });

  test('보류(사유 필수) → 보류 중에도 새 요청 불가 → 반려, 시설은 비공개 그대로', async () => {
    const c = await center();
    const f = await facility(c);
    const req = (await ask({ kind: 'facility', id: f.id, public: true, reason: '오픈' })).body;
    assert.equal((await review(req.id, 'HELD')).status, 400, '보류 사유 필수');
    assert.equal((await review(req.id, 'HELD', '사진 보완 필요')).body.status, 'HELD');
    assert.equal((await ask({ kind: 'facility', id: f.id, public: true, reason: '또' })).body.error.code, 'REQUEST_PENDING');
    const rejected = await review(req.id, 'REJECTED', '안내 부족');
    assert.deepEqual([rejected.body.status, rejected.body.reviewReason], ['REJECTED', '안내 부족']);
    assert.equal((await api.call('GET', `/facilities/${f.id}`)).status, 404);
    assert.equal((await ask({ kind: 'facility', id: f.id, public: true, reason: '재요청' })).status, 201, '반려 후 다시 요청 가능');
  });

  test('권한: 남의 센터 대상 403, 일반 회원 403, 운영자 목록은 본인 센터만', async () => {
    const c = await center();
    const p = await program(c);
    const other = await api.loginAs('CENTER_OPERATOR');
    assert.equal((await ask({ kind: 'program', id: p.id, public: true, reason: 'x' }, other.cookie)).status, 403);
    assert.equal((await ask({ kind: 'program', id: p.id, public: true, reason: 'x' }, (await api.loginAs('USER')).cookie)).status, 403);
    await ask({ kind: 'program', id: p.id, public: true, reason: '공개' });
    assert.equal((await api.call('GET', '/approval-requests', { cookie: other.cookie })).body.items.length, 0);
    assert.ok((await api.call('GET', '/approval-requests', { cookie: operator.cookie })).body.items.some(r => r.targetId === p.id));
    assert.ok((await api.call('GET', '/approval-requests?status=PENDING', { cookie: admin.cookie })).body.items.some(r => r.targetId === p.id));
    assert.equal((await review('없는요청', 'APPROVED')).status, 404);
  });

  test('충돌: 제한 중엔 요청 불가, 요청 뒤에 제한되면 승인 409', async () => {
    const c = await center();
    const p = await program(c);
    const req = (await ask({ kind: 'program', id: p.id, public: true, reason: '공개' })).body;
    await api.call('PATCH', `/admin/programs/${p.id}/restriction`, { cookie: admin.cookie, body: { restricted: true, reason: '점검' } });
    assert.equal((await review(req.id, 'APPROVED')).body.error.code, 'STATE_CHANGED');
    await review(req.id, 'REJECTED', '제한 중');
    assert.equal((await ask({ kind: 'program', id: p.id, public: true, reason: '다시' })).body.error.code, 'RESTRICTED');
  });

  test('⭐ 제한 해제는 원래 상태로: 비공개였던 프로그램은 해제해도 비공개', async () => {
    const c = await center();
    const p = await program(c); // 등록 직후 비공개
    const path = `/admin/programs/${p.id}/restriction`;
    await api.call('PATCH', path, { cookie: admin.cookie, body: { restricted: true, reason: '점검' } });
    const lifted = await api.call('PATCH', path, { cookie: admin.cookie, body: { restricted: false, reason: '완료' } });
    assert.equal(lifted.body.visibility, 'PRIVATE');
    assert.equal((await api.call('GET', `/programs/${p.id}`)).status, 404, '승인 없이 공개되지 않음');
  });

  test('관리자 직접 공개/비공개 전환: 사유 필수, 같은 상태 409, 운영자 403', async () => {
    const c = await center();
    const f = await facility(c);
    const path = `/admin/facilities/${f.id}/visibility`;
    assert.equal((await api.call('PATCH', path, { cookie: admin.cookie, body: { public: true } })).status, 400);
    assert.equal((await api.call('PATCH', path, { cookie: operator.cookie, body: { public: true, reason: 'x' } })).status, 403);
    assert.equal((await api.call('PATCH', path, { cookie: admin.cookie, body: { public: true, reason: '현장 확인' } })).body.visibility, 'PUBLIC');
    assert.equal((await api.call('GET', `/facilities/${f.id}`)).status, 200);
    assert.equal((await api.call('PATCH', path, { cookie: admin.cookie, body: { public: true, reason: '또' } })).body.error.code, 'NO_CHANGE');
  });
});

describe('승인 요청: 센터 삭제', { skip }, () => {
  test('삭제 요청 → 관리자 목록에 남은 예약 경고 → 승인하면 센터·프로그램·시설이 공개 목록에서 사라지고 기록은 보존', async () => {
    const c = await center();
    const p = await program(c);
    await db.query("UPDATE program SET visibility = 'PUBLIC' WHERE id = ?", [p.id]);
    const f = await facility(c);
    await db.query("UPDATE facility SET visibility = 'PUBLIC' WHERE id = ?", [f.id]);
    const member = await api.loginAs('USER');
    const booking = await api.call('POST', `/facilities/${f.id}/reservations`, { cookie: member.cookie, body: { date: dayFromNow(2), startTime: '10:00', endTime: '11:00' } });
    assert.equal(booking.status, 201);

    const req = await ask({ kind: 'center', id: c, reason: '운영 종료' });
    assert.equal(req.status, 201, JSON.stringify(req.body));
    const listed = (await api.call('GET', '/approval-requests?kind=center', { cookie: admin.cookie })).body.items.find(r => r.id === req.body.id);
    assert.ok(listed.warnings.some(w => w.startsWith('예약 ')), JSON.stringify(listed.warnings));
    assert.equal((await api.call('GET', '/approval-requests', { cookie: operator.cookie })).body.items.find(r => r.id === req.body.id).warnings, undefined, '경고는 관리자에게만');

    assert.equal((await review(req.body.id, 'APPROVED')).body.status, 'APPROVED');
    assert.equal((await api.call('GET', `/centers/${c}`)).status, 404);
    assert.equal((await api.call('GET', `/programs/${p.id}`)).status, 404);
    assert.equal((await api.call('GET', `/facilities/${f.id}`)).status, 404);
    const [[row]] = await db.query('SELECT deleted_at, operation_status FROM center WHERE id = ?', [c]);
    assert.ok(row.deleted_at);
    assert.equal(row.operation_status, 'SUSPENDED');
    assert.equal((await api.call('GET', '/me/facility-reservations', { cookie: member.cookie })).body.items.length, 1, '회원의 예약 기록은 남음');
    const logs = (await api.call('GET', `/admin/audit-logs?kind=center&targetId=${c}`, { cookie: admin.cookie })).body.items;
    assert.deepEqual(logs.map(l => [l.action, l.actionLabel]), [['CENTER_DELETED', '센터 삭제']]);
  });

  test('버그 수정: 센터 삭제 후 운영자는 회원 정보 조회 불가, 같은 센터의 다른 대기 요청은 자동 반려', async () => {
    const c = await center();
    const p = await program(c);
    await db.query("UPDATE program SET visibility = 'PUBLIC' WHERE id = ?", [p.id]);
    const f = await facility(c);
    await db.query("UPDATE facility SET visibility = 'PUBLIC' WHERE id = ?", [f.id]);
    const member = await api.loginAs('USER');
    await api.call('POST', `/programs/${p.id}/applications`, { cookie: member.cookie });
    await api.call('POST', `/facilities/${f.id}/reservations`, { cookie: member.cookie, body: { date: dayFromNow(2), startTime: '10:00', endTime: '11:00' } });
    const pending = (await ask({ kind: 'facility', id: f.id, public: false, reason: '비공개 전환' })).body;
    const deletion = (await ask({ kind: 'center', id: c, reason: '폐업' })).body;
    // 삭제 전에는 볼 수 있음
    assert.equal((await api.call('GET', `/operator/facilities/${f.id}/reservations`, { cookie: operator.cookie })).status, 200);

    await review(deletion.id, 'APPROVED');
    assert.equal((await api.call('GET', `/operator/facilities/${f.id}/reservations`, { cookie: operator.cookie })).status, 403);
    assert.equal((await api.call('GET', `/operator/programs/${p.id}/applications`, { cookie: operator.cookie })).status, 403);
    assert.ok(!(await api.call('GET', '/operator/facilities', { cookie: operator.cookie })).body.items.some(x => x.id === f.id));
    assert.ok(!(await api.call('GET', '/operator/programs', { cookie: operator.cookie })).body.items.some(x => x.id === p.id));
    const auto = (await api.call('GET', '/approval-requests?status=REJECTED', { cookie: admin.cookie })).body.items.find(r => r.id === pending.id);
    assert.equal(auto.reviewReason, '센터 삭제 승인으로 자동 반려되었습니다.');
  });

  test('센터 삭제 승인 후 잔여 운영 센터가 없으면 USER 권한 자동 복귀, 다른 운영 센터가 남으면 CENTER_OPERATOR 유지', async () => {
    // 1. 단일 센터 운영자 → 삭제 승인 시 USER로 복귀 + ROLE_REVOKED 감사 로그
    const soloOperator = await api.loginAs('CENTER_OPERATOR', '단독운영자');
    const soloCenter = await center(soloOperator);
    const soloReq = await ask({ kind: 'center', id: soloCenter, reason: '폐업' }, soloOperator.cookie);
    assert.equal(soloReq.status, 201, JSON.stringify(soloReq.body));
    const soloApproved = await review(soloReq.body.id, 'APPROVED');
    assert.equal(soloApproved.status, 200, JSON.stringify(soloApproved.body));

    const soloMe = await api.call('GET', '/auth/me', { cookie: soloOperator.cookie });
    assert.equal(soloMe.body.user.role, 'USER', '운영 중인 센터가 더 이상 없으면 일반 회원(USER)으로 복귀');
    const memberLogs = (await api.call('GET', `/admin/audit-logs?kind=member&targetId=${soloOperator.id}`, { cookie: admin.cookie })).body.items;
    assert.ok(memberLogs.some(log => log.action === 'ROLE_REVOKED' && log.actionLabel === '운영자 권한 해제'));

    // 2. 복수 센터 운영자 → 1개 삭제 승인 시 남은 센터가 있어 CENTER_OPERATOR 유지
    const multiOperator = await api.loginAs('CENTER_OPERATOR', '복수운영자');
    const firstCenter = await center(multiOperator);
    const secondCenter = await center(multiOperator);
    const firstReq = await ask({ kind: 'center', id: firstCenter, reason: '지점 통합' }, multiOperator.cookie);
    assert.equal(firstReq.status, 201);
    assert.equal((await review(firstReq.body.id, 'APPROVED')).status, 200);

    const multiMe = await api.call('GET', '/auth/me', { cookie: multiOperator.cookie });
    assert.equal(multiMe.body.user.role, 'CENTER_OPERATOR', '다른 활성 운영 센터가 남아 있으면 CENTER_OPERATOR 유지');
    const remainingCenters = (await api.call('GET', '/operator/centers', { cookie: multiOperator.cookie })).body.items;
    assert.deepEqual(remainingCenters.map(row => row.id), [secondCenter]);
  });
});

describe('회원 관리', { skip }, () => {
  test('목록은 이메일 가림, 이용 제한하면 즉시 로그아웃·로그인 불가, 해제하면 다시 로그인', async () => {
    const member = await api.loginAs('USER', '제한대상');
    const [[{ email }]] = await db.query('SELECT email FROM `user` WHERE id = ?', [member.id]);
    const list = (await api.call('GET', '/admin/members?search=제한대상', { cookie: admin.cookie })).body;
    const listed = list.items.find(m => m.id === member.id);
    assert.equal(listed.maskedEmail, `${email[0]}***${email.slice(email.indexOf('@'))}`);
    assert.equal(listed.accountStatus, '정상');
    assert.ok(!JSON.stringify(list).includes(email), '원래 이메일은 응답에 없음');
    assert.equal((await api.call('GET', '/admin/members', { cookie: operator.cookie })).status, 403);

    const path = `/admin/members/${member.id}/restriction`;
    assert.equal((await api.call('PATCH', path, { cookie: admin.cookie, body: { restricted: true } })).status, 400, '사유 필수');
    const restricted = await api.call('PATCH', path, { cookie: admin.cookie, body: { restricted: true, reason: '노쇼 반복' } });
    assert.deepEqual([restricted.body.accountStatus, restricted.body.restrictionReason], ['이용 제한', '노쇼 반복']);
    assert.equal((await api.call('GET', '/auth/me', { cookie: member.cookie })).body.user, null, '기존 세션 끊김');
    assert.equal((await api.call('POST', '/auth/login', { body: { email, password: 'password123' } })).status, 403);

    assert.equal((await api.call('PATCH', path, { cookie: admin.cookie, body: { restricted: false, reason: '소명 확인' } })).body.accountStatus, '정상');
    assert.equal((await api.call('POST', '/auth/login', { body: { email, password: 'password123' } })).status, 200);
    const logs = (await api.call('GET', `/admin/audit-logs?kind=member&targetId=${member.id}`, { cookie: admin.cookie })).body.items;
    assert.deepEqual(logs.map(l => l.action).sort(), ['MEMBER_RESTRICTED', 'MEMBER_UNRESTRICTED']);
    assert.equal(logs[0].actorName, '관리자');
  });

  test('관리자 본인은 제한 불가', async () => {
    const res = await api.call('PATCH', `/admin/members/${admin.id}/restriction`, { cookie: admin.cookie, body: { restricted: true, reason: 'x' } });
    assert.equal(res.body.error.code, 'SELF_ACTION');
  });
});
