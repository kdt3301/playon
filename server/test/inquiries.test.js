import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createTestDb } from './helpers/testDb.js';
import { startServer } from './helpers/api.js';

// 고객센터 문의 API 통합 테스트 (로컬 MySQL playon_test_inquiries)
const { db, skip } = await createTestDb('inquiries');
let api, admin, member, other, operator;

before(async () => {
  if (skip) return;
  api = await startServer(db);
  admin = await api.loginAs('ADMIN', '운영팀');
  member = await api.loginAs('USER', '문의회원');
  other = await api.loginAs('USER', '다른회원');
  operator = await api.loginAs('CENTER_OPERATOR', '운영자');
});
after(async () => { if (skip) return; await api.close(); await db.end(); });

const write = (cookie, body) => api.call('POST', '/inquiries', { cookie, body });
const sample = { category: 'RESERVATION', title: ' 예약 변경 문의 ', content: '예약 시간을 바꾸고 싶어요.' };

describe('고객센터 문의', { skip }, () => {
  test('작성: 회원·운영자 가능, 관리자 403, 비로그인 401, 공백 정리·유형 이름', async () => {
    const res = await write(member.cookie, sample);
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.deepEqual([res.body.title, res.body.categoryLabel, res.body.status, res.body.statusLabel, res.body.canEdit, res.body.answer],
      ['예약 변경 문의', '예약·수강', 'WAITING', '답변 대기', true, null]);
    assert.equal((await write(operator.cookie, { ...sample, category: 'CENTER' })).status, 201);
    assert.equal((await write(admin.cookie, sample)).status, 403);
    assert.equal((await api.call('POST', '/inquiries', { body: sample })).status, 401);
  });

  test('입력 검사: 유형·제목·내용', async () => {
    const res = await write(member.cookie, { category: 'WRONG', title: ' ', content: '' });
    assert.equal(res.status, 400);
    assert.deepEqual(Object.keys(res.body.error.fieldErrors).sort(), ['category', 'content', 'title']);
    assert.equal((await write(member.cookie, { ...sample, title: 'x'.repeat(151) })).status, 400);
  });

  test('본인 문의만: 내 목록에는 내 것만, 남의 상세는 404, 관리자는 작성자 정보와 함께 조회', async () => {
    const mine = (await write(member.cookie, { ...sample, title: '내 문의' })).body;
    const list = await api.call('GET', '/me/inquiries', { cookie: member.cookie });
    assert.ok(list.body.items.every(row => row.title !== undefined && !('authorName' in row)));
    assert.ok(list.body.items.some(row => row.id === mine.id));
    assert.ok(!(await api.call('GET', '/me/inquiries', { cookie: other.cookie })).body.items.some(row => row.id === mine.id));
    assert.equal((await api.call('GET', `/inquiries/${mine.id}`, { cookie: other.cookie })).status, 404);
    const asAdmin = await api.call('GET', `/inquiries/${mine.id}`, { cookie: admin.cookie });
    assert.equal(asAdmin.status, 200);
    assert.equal(asAdmin.body.authorName, '문의회원');
  });

  test('답변 전 수정·삭제 → 답변 후에는 409, 남의 문의 수정은 404', async () => {
    const row = (await write(member.cookie, sample)).body;
    const edited = await api.call('PATCH', `/inquiries/${row.id}`, { cookie: member.cookie, body: { title: '제목 수정', category: 'ACCOUNT' } });
    assert.equal(edited.status, 200);
    assert.deepEqual([edited.body.title, edited.body.category, edited.body.content], ['제목 수정', 'ACCOUNT', sample.content]);
    assert.equal((await api.call('PATCH', `/inquiries/${row.id}`, { cookie: other.cookie, body: { title: '남이 수정' } })).status, 404);

    const answered = await api.call('POST', `/admin/inquiries/${row.id}/answer`, { cookie: admin.cookie, body: { answer: ' 마이페이지에서 변경할 수 있어요. ' } });
    assert.equal(answered.status, 200);
    assert.deepEqual([answered.body.status, answered.body.answer, answered.body.answererName, answered.body.canEdit], ['ANSWERED', '마이페이지에서 변경할 수 있어요.', '운영팀', false]);
    assert.ok(answered.body.answeredAt);

    const late = await api.call('PATCH', `/inquiries/${row.id}`, { cookie: member.cookie, body: { title: '늦은 수정' } });
    assert.equal(late.status, 409);
    assert.equal(late.body.error.code, 'ALREADY_ANSWERED');
    assert.equal((await api.call('DELETE', `/inquiries/${row.id}`, { cookie: member.cookie })).status, 409);

    // 회원은 답변을 내 목록에서 확인
    const mine = (await api.call('GET', '/me/inquiries', { cookie: member.cookie })).body.items.find(item => item.id === row.id);
    assert.equal(mine.answer, '마이페이지에서 변경할 수 있어요.');
  });

  test('삭제: 답변 전이면 숨김 처리(DB 행은 남음), 목록·상세에서 사라지고 답변 불가', async () => {
    const row = (await write(member.cookie, sample)).body;
    assert.equal((await api.call('DELETE', `/inquiries/${row.id}`, { cookie: member.cookie })).status, 200);
    assert.ok(!(await api.call('GET', '/me/inquiries', { cookie: member.cookie })).body.items.some(item => item.id === row.id));
    assert.equal((await api.call('GET', `/inquiries/${row.id}`, { cookie: admin.cookie })).status, 404);
    assert.equal((await api.call('POST', `/admin/inquiries/${row.id}/answer`, { cookie: admin.cookie, body: { answer: '답변' } })).status, 404);
    const [[stored]] = await db.query('SELECT deleted_at FROM inquiry WHERE id = ?', [row.id]);
    assert.ok(stored.deleted_at);
  });

  test('관리자 목록: 답변 대기 먼저·필터, 관리자만, 빈 답변 400', async () => {
    const waiting = (await write(member.cookie, { ...sample, category: 'OTHER', title: '대기 문의' })).body;
    const list = await api.call('GET', '/admin/inquiries', { cookie: admin.cookie });
    assert.equal(list.status, 200);
    const statuses = list.body.items.map(row => row.status);
    assert.deepEqual(statuses, [...statuses].sort((a, b) => (a === 'ANSWERED') - (b === 'ANSWERED')), '대기 먼저');
    const filtered = await api.call('GET', '/admin/inquiries?status=WAITING&category=OTHER', { cookie: admin.cookie });
    assert.ok(filtered.body.items.length >= 1 && filtered.body.items.every(row => row.status === 'WAITING' && row.category === 'OTHER'));
    assert.ok(filtered.body.items.some(row => row.id === waiting.id && row.authorName === '문의회원'));
    assert.equal((await api.call('GET', '/admin/inquiries', { cookie: member.cookie })).status, 403);
    assert.equal((await api.call('POST', `/admin/inquiries/${waiting.id}/answer`, { cookie: admin.cookie, body: { answer: '  ' } })).status, 400);
  });

  test('DB 제약: 답변 완료인데 답변 내용이 없으면 거부 (CHECK)', async () => {
    const row = (await write(member.cookie, sample)).body;
    await assert.rejects(db.query("UPDATE inquiry SET status = 'ANSWERED' WHERE id = ?", [row.id]), /ck_inquiry_answered/);
  });
});
