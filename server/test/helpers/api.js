import assert from 'node:assert/strict';
import { createApp } from '../../src/app.js';

// 통합 테스트 공통 도구: 서버 띄우기, 요청 보내기, 역할별 로그인 계정 만들기
export const ORIGIN = 'http://localhost:5173';
const RELAXED_LIMITS = { login: { windowMinutes: 15, limit: 10000 }, public: { windowMinutes: 15, limit: 10000 }, social: { windowMinutes: 15, limit: 10000 } };

export async function startServer(db, extra = {}) {
  const app = createApp({
    db,
    config: { clientOrigins: [ORIGIN], ...(extra.config || {}) },
    rateLimits: RELAXED_LIMITS,
    ...(extra.aiParser ? { aiParser: extra.aiParser } : {}),
    ...(extra.aiRecommender ? { aiRecommender: extra.aiRecommender } : {}),
    ...(extra.aiScheduler ? { aiScheduler: extra.aiScheduler } : {}),
  });
  const server = await new Promise(resolve => { const s = app.listen(0, () => resolve(s)); });
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;

  async function call(method, path, { body, cookie } = {}) {
    const headers = { Origin: ORIGIN };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null, setCookie: res.headers.get('set-cookie') };
  }

  // 이미지 업로드 (본문 = 파일 바이트 그대로)
  async function upload(buffer, { type = 'image/png', name = 'photo.png', cookie, alt, rawHeaders = {} } = {}) {
    const headers = { Origin: ORIGIN, 'Content-Type': type, 'X-File-Name': encodeURIComponent(name), ...rawHeaders };
    if (cookie) headers.Cookie = cookie;
    if (alt) headers['X-Alt-Text'] = encodeURIComponent(alt);
    const res = await fetch(`${base}/images`, { method: 'POST', headers, body: buffer });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  }
  // 이미지 받기 (바이트·헤더 확인용)
  async function download(url) {
    const res = await fetch(base.replace('/api/v1', '') + url);
    return { status: res.status, headers: res.headers, bytes: Buffer.from(await res.arrayBuffer()) };
  }

  let seq = 0;
  // 회원가입 → (역할 변경) → 로그인 후 쿠키 반환
  async function loginAs(role = 'USER', name = '테스트') {
    seq += 1;
    const tag = `${role.toLowerCase().replace('_', '')}${seq}${Date.now() % 100000}`;
    const input = { name, username: `u${tag}`.slice(0, 20), email: `${tag}@example.invalid`, password: 'password123', phone: '010-1234-5678', birthDate: '2000-01-01', terms: true, privacy: true };
    const signup = await call('POST', '/auth/signup', { body: input });
    assert.equal(signup.status, 201, JSON.stringify(signup.body));
    if (role !== 'USER') await db.query('UPDATE `user` SET role = ? WHERE id = ?', [role, signup.body.user.id]);
    const login = await call('POST', '/auth/login', { body: { email: input.email, password: input.password } });
    assert.equal(login.status, 200);
    return { id: signup.body.user.id, cookie: login.setCookie.match(/playon_sid=[^;]*/)[0] };
  }

  return { call, upload, download, loginAs, close: () => new Promise(resolve => server.close(resolve)) };
}
