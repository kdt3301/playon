import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

// 실제 DB 없이 앱 동작(헬스체크, 오류 형식, CORS)을 확인합니다.
let dbHealthy = true;
const fakeDb = {
  async query() {
    if (!dbHealthy) throw Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
    return [[{ version: '8.0.46', timeZone: '+00:00' }]];
  },
};

let server, base;
before(async () => {
  const app = createApp({ db: fakeDb, config: { clientOrigins: ['http://localhost:5173'] } });
  await new Promise(resolve => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => new Promise(resolve => server.close(resolve)));

test('GET /api/health 는 ok를 반환한다', async () => {
  const res = await fetch(`${base}/api/health`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: 'ok' });
  assert.match(res.headers.get('x-request-id'), /^[0-9a-f-]{36}$/);
});

test('GET /api/health/db 는 DB 정상 시 버전과 UTC 시간대를 반환한다', async () => {
  dbHealthy = true;
  const res = await fetch(`${base}/api/health/db`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: 'ok', mysqlVersion: '8.0.46', timeZone: '+00:00' });
});

test('GET /api/health/db 는 DB 장애 시 503과 내부 오류를 숨긴 응답을 반환한다', async () => {
  dbHealthy = false;
  const res = await fetch(`${base}/api/health/db`);
  const body = await res.json();
  assert.equal(res.status, 503);
  assert.equal(body.error.code, 'DB_UNAVAILABLE');
  assert.ok(!JSON.stringify(body).includes('ECONNREFUSED'));
  dbHealthy = true;
});

test('없는 API는 명세 형식의 404를 반환한다', async () => {
  const res = await fetch(`${base}/api/nope`);
  const body = await res.json();
  assert.equal(res.status, 404);
  assert.equal(body.error.code, 'NOT_FOUND');
  assert.deepEqual(body.error.fieldErrors, {});
  assert.equal(body.error.requestId, res.headers.get('x-request-id'));
});

test('잘못된 JSON 본문은 400 VALIDATION_FAILED를 반환한다', async () => {
  const res = await fetch(`${base}/api/nope`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad' });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error.code, 'VALIDATION_FAILED');
});

test('CORS: 등록된 프론트 주소만 허용한다', async () => {
  const ok = await fetch(`${base}/api/health`, { headers: { Origin: 'http://localhost:5173' } });
  assert.equal(ok.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  assert.equal(ok.headers.get('access-control-allow-credentials'), 'true');
  const blocked = await fetch(`${base}/api/health`, { headers: { Origin: 'https://evil.example' } });
  assert.equal(blocked.headers.get('access-control-allow-origin'), null);
});
