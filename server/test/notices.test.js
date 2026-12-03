import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createTestDb } from './helpers/testDb.js';
import { startServer } from './helpers/api.js';

// 공지사항 API 통합 테스트 (로컬 MySQL playon_test_notices)
const { db, skip } = await createTestDb('notices');
let api, admin;

before(async () => {
  if (skip) return;
  api = await startServer(db);
  admin = await api.loginAs('ADMIN', '운영팀');
});
after(async () => { if (skip) return; await api.close(); await db.end(); });

const write = (body, cookie = admin.cookie) => api.call('POST', '/notices', { cookie, body });

describe('공지사항', { skip }, () => {
  test('작성: 번호 발급·작성자 이름·분류 이름, 관리자만 (회원·운영자 403, 비로그인 401)', async () => {
    const res = await write({ title: ' 서비스 오픈 ', content: '안녕하세요', category: 'EVENT' });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.title, '서비스 오픈', '앞뒤 공백 제거');
    assert.ok(Number.isSafeInteger(res.body.displayNumber) && res.body.displayNumber > 0);
    assert.deepEqual([res.body.author, res.body.categoryLabel, res.body.pinned, res.body.views], ['운영팀', '이벤트·할인 혜택', false, 0]);
    assert.equal((await write({ title: 'x', content: 'y' }, (await api.loginAs('USER')).cookie)).status, 403);
    assert.equal((await write({ title: 'x', content: 'y' }, (await api.loginAs('CENTER_OPERATOR')).cookie)).status, 403);
    assert.equal((await api.call('POST', '/notices', { body: { title: 'x', content: 'y' } })).status, 401);
  });

  test('입력 검사: 제목·본문 필수, 없는 분류 400, 분류를 안 보내면 일반 공지', async () => {
    const bad = await write({ title: ' ', content: '', category: 'NEWS' });
    assert.equal(bad.status, 400);
    assert.deepEqual(Object.keys(bad.body.error.fieldErrors).sort(), ['category', 'content', 'title']);
    assert.equal((await write({ title: '분류 없음', content: '본문' })).body.category, 'GENERAL');
  });

  test('목록: 고정 공지 먼저 → 최신순, 분류·검색 필터', async () => {
    const old = (await write({ title: '목록-고정', content: '중요', category: 'IMPORTANT', pinned: true })).body;
    await new Promise(r => setTimeout(r, 5));
    const newer = (await write({ title: '목록-최신', content: '점검 안내', category: 'MAINTENANCE' })).body;
    const items = (await api.call('GET', '/notices?search=목록-')).body.items;
    assert.deepEqual(items.map(n => n.id), [old.id, newer.id], '고정 공지가 더 오래됐어도 먼저');
    assert.deepEqual((await api.call('GET', '/notices?category=MAINTENANCE&search=목록')).body.items.map(n => n.id), [newer.id]);
  });

  test('상세: 열 때마다 조회수 +1 (동시에 10번 열어도 정확히 10), 수정 시각은 그대로', async () => {
    const n = (await write({ title: '조회수', content: '본문' })).body;
    assert.equal((await api.call('GET', `/notices/${n.id}`)).body.views, 1);
    await Promise.all(Array.from({ length: 10 }, () => api.call('GET', `/notices/${n.id}`)));
    const detail = (await api.call('GET', `/notices/${n.id}`)).body;
    assert.equal(detail.views, 12);
    assert.equal(detail.updatedAt, n.updatedAt, '조회는 수정으로 치지 않음');
    assert.equal((await api.call('GET', '/notices/없는공지')).status, 404);
  });

  test('수정: 일부만 보내도 됨, 오래된 version 409, 조치 기록', async () => {
    const n = (await write({ title: '수정 전', content: '본문', category: 'GENERAL' })).body;
    const updated = await api.call('PATCH', `/notices/${n.id}`, { cookie: admin.cookie, body: { title: '수정 후', pinned: true, version: n.version } });
    assert.equal(updated.status, 200);
    assert.deepEqual([updated.body.title, updated.body.content, updated.body.pinned], ['수정 후', '본문', true]);
    const stale = await api.call('PATCH', `/notices/${n.id}`, { cookie: admin.cookie, body: { title: '또', version: n.version } });
    assert.equal(stale.body.error.code, 'STALE_VERSION');
    const logs = (await api.call('GET', `/admin/audit-logs?kind=notice&targetId=${n.id}`, { cookie: admin.cookie })).body.items;
    assert.deepEqual(logs.map(l => l.action).sort(), ['NOTICE_CREATED', 'NOTICE_UPDATED']);
  });

  test('삭제: 목록·상세에서 사라지고 행은 남음, 두 번 삭제 404, 번호는 재사용 안 함', async () => {
    const n = (await write({ title: '삭제 대상', content: '본문' })).body;
    assert.equal((await api.call('DELETE', `/notices/${n.id}`, { cookie: admin.cookie })).status, 200);
    assert.equal((await api.call('GET', `/notices/${n.id}`)).status, 404);
    assert.ok(!(await api.call('GET', '/notices?search=삭제 대상')).body.items.length);
    assert.equal((await api.call('DELETE', `/notices/${n.id}`, { cookie: admin.cookie })).status, 404);
    const [[row]] = await db.query('SELECT deleted_at FROM notice WHERE id = ?', [n.id]);
    assert.ok(row.deleted_at);
    const next = (await write({ title: '다음 공지', content: '본문' })).body;
    assert.ok(next.displayNumber > n.displayNumber);
  });
});
