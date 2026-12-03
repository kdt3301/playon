import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { SESSION_COOKIE } from '../src/auth/sessions.js';
import { createMailer } from '../src/auth/mailer.js';
import { createTestDb } from './helpers/testDb.js';

// 비밀번호 찾기·재설정 통합 테스트 (로컬 Docker의 playon_test_passwordreset)
// 메일은 실제로 보내지 않고, 가짜 발송기가 받은 링크를 테스트에서 꺼내 씁니다.
const { db, skip } = await createTestDb('passwordreset');
const ORIGIN = 'http://localhost:5173';
const sent = [];
const mailer = { mode: 'test', async sendPasswordReset(mail) { sent.push(mail); } };
let server, base;

before(async () => {
  if (skip) return;
  const limits = { windowMinutes: 15, limit: 1000 };
  const app = createApp({ db, mailer, config: { clientOrigins: [ORIGIN], clientUrl: ORIGIN }, rateLimits: { login: limits, public: limits, passwordReset: limits } });
  await new Promise(resolve => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
});
after(async () => {
  if (skip) return;
  await new Promise(resolve => server.close(resolve));
  await db.end();
});

async function call(method, path, { body, cookie } = {}) {
  const headers = { Origin: ORIGIN };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, setCookie: res.headers.get('set-cookie') };
}
const sessionCookie = setCookie => setCookie?.match(new RegExp(`${SESSION_COOKIE}=([^;]*)`))?.[0];
const tokenOf = mail => new URLSearchParams(mail.link.split('?')[1]).get('token');

let seq = 0;
async function member() {
  seq += 1;
  const email = `reset${seq}@example.invalid`;
  const res = await call('POST', '/auth/signup', { body: { name: '재설정회원', username: `reset${seq}x`, email, password: 'oldpassword1', phone: '010-1234-5678', birthDate: '2000-01-01', terms: true, privacy: true } });
  assert.equal(res.status, 201);
  const login = await call('POST', '/auth/login', { body: { email, password: 'oldpassword1' } });
  return { email, id: res.body.user?.id ?? login.body.user.id, cookie: sessionCookie(login.setCookie) };
}
async function requestLink(email) {
  const before = sent.length;
  const res = await call('POST', '/auth/password-reset/request', { body: { email } });
  assert.equal(res.status, 202);
  return sent.length > before ? sent.at(-1) : null;
}

describe('비밀번호 찾기·재설정', { skip }, () => {
  test('요청 → 링크 메일 → 확인 → 변경 → 새 비밀번호로 로그인, 모든 세션 로그아웃', async () => {
    const user = await member();
    const mail = await requestLink(user.email);
    assert.ok(mail, '메일이 발송되어야 함');
    assert.equal(mail.to, user.email);
    assert.equal(mail.minutes, 30);
    assert.match(mail.link, /^http:\/\/localhost:5173\/#\/reset-password\?token=/);
    const token = tokenOf(mail);

    // DB 에는 토큰 원문이 아니라 해시만 저장
    const [[row]] = await db.query('SELECT token_hash, TIMESTAMPDIFF(MINUTE, created_at, expires_at) AS minutes FROM password_reset_token WHERE user_id = ?', [user.id]);
    assert.notEqual(row.token_hash, token);
    assert.equal(row.token_hash.length, 64);
    assert.equal(Number(row.minutes), 30);

    assert.deepEqual((await call('POST', '/auth/password-reset/verify', { body: { token } })).body, { status: 'valid' });
    const done = await call('POST', '/auth/password-reset/confirm', { body: { token, password: 'newpassword1' } });
    assert.equal(done.status, 200);

    // 기존 세션은 로그아웃
    assert.equal((await call('GET', '/auth/me', { cookie: user.cookie })).body.user, null);
    assert.equal((await call('POST', '/auth/login', { body: { email: user.email, password: 'oldpassword1' } })).status, 401);
    assert.equal((await call('POST', '/auth/login', { body: { email: user.email, password: 'newpassword1' } })).status, 200);

    // 한 번 쓴 링크는 다시 못 씀
    assert.deepEqual((await call('POST', '/auth/password-reset/verify', { body: { token } })).body, { status: 'invalid' });
    const again = await call('POST', '/auth/password-reset/confirm', { body: { token, password: 'another12345' } });
    assert.equal(again.status, 400);
    assert.equal(again.body.error.code, 'TOKEN_INVALID');
  });

  test('없는 이메일·소셜 전용·이용 제한 계정: 응답은 같고 메일은 안 보냄', async () => {
    const before = sent.length;
    const missing = await call('POST', '/auth/password-reset/request', { body: { email: 'nobody@example.invalid' } });
    assert.equal(missing.status, 202);

    const social = await member();
    await db.query('UPDATE `user` SET password_hash = NULL WHERE id = ?', [social.id]);
    const socialRes = await call('POST', '/auth/password-reset/request', { body: { email: social.email } });

    const restricted = await member();
    await db.query("UPDATE `user` SET account_status = 'RESTRICTED', restricted_at = NOW(3), restricted_reason = '테스트' WHERE id = ?", [restricted.id]);
    const restrictedRes = await call('POST', '/auth/password-reset/request', { body: { email: restricted.email } });

    assert.equal(sent.length, before);
    assert.deepEqual(socialRes.body, missing.body);
    assert.deepEqual(restrictedRes.body, missing.body);
  });

  test('새로 요청하면 이전 링크는 무효', async () => {
    const user = await member();
    const first = tokenOf(await requestLink(user.email));
    const second = tokenOf(await requestLink(user.email));
    assert.deepEqual((await call('POST', '/auth/password-reset/verify', { body: { token: first } })).body, { status: 'invalid' });
    assert.deepEqual((await call('POST', '/auth/password-reset/verify', { body: { token: second } })).body, { status: 'valid' });
  });

  test('링크를 받은 뒤 이용 제한된 계정: 확인 단계부터 invalid (입력 전에 안내)', async () => {
    const user = await member();
    const token = tokenOf(await requestLink(user.email));
    await db.query("UPDATE `user` SET account_status = 'RESTRICTED', restricted_at = NOW(3), restricted_reason = '테스트' WHERE id = ?", [user.id]);
    assert.deepEqual((await call('POST', '/auth/password-reset/verify', { body: { token } })).body, { status: 'invalid' });
    const res = await call('POST', '/auth/password-reset/confirm', { body: { token, password: 'newpassword1' } });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'TOKEN_INVALID');
  });

  test('메일 발송을 기다리지 않고 바로 응답 (가입 여부에 따라 응답 시간이 달라지지 않게)', async () => {
    let release = null;
    const slowMailer = { mode: 'test', sendPasswordReset: () => new Promise(resolve => { release = resolve; }) };
    const limits = { windowMinutes: 15, limit: 1000 };
    const app = createApp({ db, mailer: slowMailer, config: { clientOrigins: [ORIGIN], clientUrl: ORIGIN }, rateLimits: { login: limits, public: limits, passwordReset: limits } });
    const slowServer = await new Promise(resolve => { const s = app.listen(0, () => resolve(s)); });
    try {
      const user = await member();
      const started = Date.now();
      const res = await fetch(`http://127.0.0.1:${slowServer.address().port}/api/v1/auth/password-reset/request`, {
        method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: user.email }),
      });
      assert.equal(res.status, 202);
      assert.ok(Date.now() - started < 1000, '메일이 끝나기 전에 응답');
      await new Promise(resolve => setTimeout(resolve, 20));
      assert.ok(release, '발송은 응답 뒤에 시작됨');
    } finally {
      release?.();
      await new Promise(resolve => slowServer.close(resolve));
    }
  });

  test('만료된 링크는 expired, 변경 불가', async () => {
    const user = await member();
    const token = tokenOf(await requestLink(user.email));
    await db.query('UPDATE password_reset_token SET created_at = NOW(3) - INTERVAL 40 MINUTE, expires_at = NOW(3) - INTERVAL 10 MINUTE WHERE user_id = ?', [user.id]);
    assert.deepEqual((await call('POST', '/auth/password-reset/verify', { body: { token } })).body, { status: 'expired' });
    const res = await call('POST', '/auth/password-reset/confirm', { body: { token, password: 'newpassword1' } });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'TOKEN_EXPIRED');
  });

  test('입력 검사: 잘못된 이메일 400, 짧은 비밀번호 400, 이상한 토큰 invalid', async () => {
    assert.equal((await call('POST', '/auth/password-reset/request', { body: { email: 'not-an-email' } })).status, 400);
    const user = await member();
    const token = tokenOf(await requestLink(user.email));
    const short = await call('POST', '/auth/password-reset/confirm', { body: { token, password: 'short' } });
    assert.equal(short.status, 400);
    assert.ok(short.body.error.fieldErrors.password);
    // 짧은 비밀번호로 실패해도 링크는 그대로 사용 가능
    assert.deepEqual((await call('POST', '/auth/password-reset/verify', { body: { token } })).body, { status: 'valid' });
    for (const bad of ['', 'x'.repeat(300), 123, null]) {
      assert.deepEqual((await call('POST', '/auth/password-reset/verify', { body: { token: bad } })).body, { status: 'invalid' });
    }
  });

  test('메일 설정이 없으면 콘솔 발송기 (링크를 로그로 출력)', async () => {
    const lines = [];
    const consoleMailer = createMailer({}, { log: line => lines.push(line) });
    assert.equal(consoleMailer.mode, 'console');
    await consoleMailer.sendPasswordReset({ to: 'a@example.invalid', link: 'http://x/#/reset-password?token=abc', minutes: 30 });
    assert.match(lines[0], /token=abc/);
    assert.equal(createMailer({ host: 'smtp.example.invalid', port: 587 }).mode, 'smtp');
  });
});
