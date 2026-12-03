import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { createSocialClient } from '../src/auth/social/providers.js';
import { createTestDb } from './helpers/testDb.js';

// 카카오·구글 로그인 통합 테스트
// 실제 카카오/구글 서버 대신 가짜 응답(fakeFetch)을 사용하고, DB는 로컬 MySQL(playon_test_social)을 사용합니다.
const { db, skip } = await createTestDb('social');
const ORIGIN = 'http://localhost:5173';
const CLIENT_URL = 'http://localhost:5173';
const settings = {
  kakao: { clientId: 'kakao-test-key', clientSecret: 'kakao-test-secret', redirectUri: 'http://localhost:4000/api/v1/auth/social/kakao/callback' },
  google: { clientId: 'google-test-id', clientSecret: 'google-test-secret', redirectUri: 'http://localhost:4000/api/v1/auth/social/google/callback' },
};

// code 값 → 카카오/구글이 돌려줄 사용자 정보
const profiles = new Map();
const providerCalls = [];
async function fakeFetch(url, init = {}) {
  providerCalls.push({ url: String(url), body: init.body ? String(init.body) : null });
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  if (String(url).endsWith('/token')) {
    const code = new URLSearchParams(String(init.body)).get('code');
    if (code === 'token-fails') return json(400, { error: 'invalid_grant' });
    return json(200, { access_token: `access-${code}` });
  }
  const code = init.headers.Authorization.replace('Bearer access-', '');
  return json(200, profiles.get(code));
}
const kakaoProfile = (id, email, { verified = true, nickname = '카카오회원' } = {}) =>
  ({ id, kakao_account: { email, is_email_valid: verified, is_email_verified: verified, profile: { nickname } } });
const googleProfile = (sub, email, { verified = true, name = '구글회원' } = {}) => ({ sub, email, email_verified: verified, name });

let server, base;
before(async () => {
  if (skip) return;
  const app = createApp({
    db,
    config: { clientOrigins: [ORIGIN], clientUrl: CLIENT_URL, social: settings },
    social: createSocialClient({ settings, fetchImpl: fakeFetch }),
    rateLimits: { login: { windowMinutes: 15, limit: 1000 }, public: { windowMinutes: 15, limit: 1000 }, social: { windowMinutes: 15, limit: 1000 } },
  });
  await new Promise(resolve => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
});
after(async () => {
  if (skip) return;
  await new Promise(resolve => server.close(resolve));
  await db.end();
});

// 아주 단순한 쿠키 저장소 (브라우저 흉내)
function jar() {
  const cookies = new Map();
  return {
    store(res) {
      for (const line of res.headers.getSetCookie()) {
        const [pair] = line.split(';');
        const [name, ...rest] = pair.split('=');
        const value = rest.join('=');
        if (!value || /Expires=Thu, 01 Jan 1970/i.test(line)) cookies.delete(name); else cookies.set(name, value);
      }
    },
    header: () => [...cookies].map(([k, v]) => `${k}=${v}`).join('; '),
    has: name => cookies.has(name),
    set: (name, value) => cookies.set(name, value),
  };
}

async function request(cookies, method, path, body) {
  const headers = { Origin: ORIGIN, Cookie: cookies.header() };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
  cookies.store(res);
  return res;
}

// 시작 → (카카오/구글 화면은 건너뜀) → callback 까지 진행하고 최종 이동 주소를 돌려줌
async function socialLogin(provider, code, cookies = jar()) {
  const start = await request(cookies, 'GET', `/auth/social/${provider}/start`);
  assert.equal(start.status, 302);
  const state = new URL(start.headers.get('location')).searchParams.get('state');
  const callback = await request(cookies, 'GET', `/auth/social/${provider}/callback?code=${code}&state=${state}`);
  assert.equal(callback.status, 302);
  return { cookies, location: callback.headers.get('location') };
}

const hashOf = location => location.replace(`${CLIENT_URL}/#`, '');

async function firstLogin(provider, code, profile) {
  profiles.set(code, profile);
  const { cookies, location } = await socialLogin(provider, code);
  assert.equal(hashOf(location), '/main');
  return { cookies, user: (await (await request(cookies, 'GET', '/auth/me')).json()).user };
}

describe('소셜 로그인 (가짜 카카오·구글 + MySQL)', { skip }, () => {
  test('시작: 카카오 로그인 페이지로 이동, state를 서명 쿠키로 보관', async () => {
    const cookies = jar();
    const res = await request(cookies, 'GET', '/auth/social/kakao/start');
    const url = new URL(res.headers.get('location'));
    assert.equal(url.origin + url.pathname, 'https://kauth.kakao.com/oauth/authorize');
    assert.equal(url.searchParams.get('client_id'), 'kakao-test-key');
    assert.equal(url.searchParams.get('redirect_uri'), settings.kakao.redirectUri);
    assert.ok(url.searchParams.get('state').length >= 30);
    assert.ok(cookies.has('playon_oauth'));
    assert.ok(!url.toString().includes('kakao-test-secret'), '시크릿은 브라우저로 보내지 않음');
  });

  test('시작: 구글은 openid email profile + PKCE(S256), POST로 주소만 받을 수도 있음', async () => {
    const res = await request(jar(), 'POST', '/auth/social/google/start');
    const url = new URL((await res.json()).authorizationUrl);
    assert.equal(url.searchParams.get('scope'), 'openid email profile');
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
    assert.ok(url.searchParams.get('code_challenge'));
  });

  test('지원하지 않는 방식은 404, 키가 없으면 503', async () => {
    assert.equal((await request(jar(), 'GET', '/auth/social/naver/start')).status, 404);
    const app = createApp({ db, config: { clientOrigins: [ORIGIN], social: {} } });
    const s = await new Promise(resolve => { const x = app.listen(0, () => resolve(x)); });
    const res = await fetch(`http://127.0.0.1:${s.address().port}/api/v1/auth/social/kakao/start`, { redirect: 'manual' });
    assert.equal(res.status, 503);
    assert.equal((await res.json()).error.code, 'SOCIAL_NOT_CONFIGURED');
    await new Promise(resolve => s.close(resolve));
  });

  test('처음 온 사람: 동의 화면 없이 바로 가입·로그인 후 #/main, 회원·소셜계정·약관 동의 저장', async () => {
    profiles.set('k-new', kakaoProfile(1001, 'Kakao.New@Example.com', { nickname: '카카오신규' }));
    const { cookies, location } = await socialLogin('kakao', 'k-new');
    assert.equal(hashOf(location), '/main');
    assert.ok(cookies.has('playon_sid'), '세션 쿠키 발급');
    assert.ok(!cookies.has('playon_oauth'), 'state 쿠키는 사용 후 삭제');

    const { user } = await (await request(cookies, 'GET', '/auth/me')).json();
    assert.equal(user.email, 'kakao.new@example.com');
    assert.equal(user.displayName, '카카오신규');
    assert.equal(user.username, null);
    assert.equal(user.role, 'USER');

    const [[row]] = await db.query('SELECT password_hash, email_verified_at FROM `user` WHERE id = ?', [user.id]);
    assert.equal(row.password_hash, null);
    assert.ok(row.email_verified_at);
    const [[account]] = await db.query('SELECT provider, provider_user_id FROM user_social_account WHERE user_id = ?', [user.id]);
    assert.deepEqual({ ...account }, { provider: 'KAKAO', provider_user_id: '1001' });
    const [consents] = await db.query('SELECT consent_type, consent_version FROM user_consent WHERE user_id = ?', [user.id]);
    assert.deepEqual(consents.map(c => c.consent_type).sort(), ['PRIVACY', 'TERMS']);
  });

  test('닉네임이 없으면 이름을 "회원"으로 저장', async () => {
    const { user } = await firstLogin('google', 'g-noname', googleProfile('g-100', 'noname@example.com', { name: '' }));
    assert.equal(user.displayName, '회원');
  });

  test('다시 로그인: 같은 회원으로 로그인되고 회원이 새로 생기지 않음', async () => {
    const { user } = await firstLogin('google', 'g-again-1', googleProfile('g-500', 'again@example.com'));
    profiles.set('g-again-2', googleProfile('g-500', 'again@example.com', { name: '바뀐이름' }));
    const { cookies, location } = await socialLogin('google', 'g-again-2');
    assert.equal(hashOf(location), '/main');
    assert.equal((await (await request(cookies, 'GET', '/auth/me')).json()).user.id, user.id);
    const [[{ n }]] = await db.query('SELECT COUNT(*) AS n FROM `user` WHERE email = ?', ['again@example.com']);
    assert.equal(n, 1, '회원이 새로 생기지 않음');
  });

  test('이메일 중복: 일반 가입 이메일이면 막고 method=password 안내', async () => {
    const signup = await request(jar(), 'POST', '/auth/signup', { name: '일반', username: 'plain01', email: 'plain@example.com', password: 'password123', phone: '010-1234-5678', birthDate: '2000-01-01', terms: true, privacy: true });
    assert.equal(signup.status, 201);
    profiles.set('k-plain', kakaoProfile(2002, 'PLAIN@example.com'));
    const { location } = await socialLogin('kakao', 'k-plain');
    assert.equal(hashOf(location), '/login?socialError=EMAIL_IN_USE&method=password');
  });

  test('이메일 중복: 카카오로 가입한 이메일로 구글 로그인하면 막고 method=kakao 안내 (자동 합치기 없음)', async () => {
    await firstLogin('kakao', 'k-both', kakaoProfile(3003, 'both@example.com'));
    profiles.set('g-both', googleProfile('g-3003', 'both@example.com'));
    const { location } = await socialLogin('google', 'g-both');
    assert.equal(hashOf(location), '/login?socialError=EMAIL_IN_USE&method=kakao');
    const [[{ n }]] = await db.query("SELECT COUNT(*) AS n FROM user_social_account WHERE provider_email = 'both@example.com'");
    assert.equal(n, 1);
  });

  test('실패 처리: 취소, state 불일치, 이메일 미인증, 토큰 발급 실패', async () => {
    const cancelled = await request(jar(), 'GET', '/auth/social/kakao/callback?error=access_denied&state=x');
    assert.equal(hashOf(cancelled.headers.get('location')), '/login?socialError=CANCELLED');

    const noState = await request(jar(), 'GET', '/auth/social/kakao/callback?code=k-new&state=forged');
    assert.equal(hashOf(noState.headers.get('location')), '/login?socialError=STATE_MISMATCH');

    profiles.set('k-unverified', kakaoProfile(4004, 'unverified@example.com', { verified: false }));
    assert.equal(hashOf((await socialLogin('kakao', 'k-unverified')).location), '/login?socialError=EMAIL_REQUIRED&provider=kakao');

    assert.equal(hashOf((await socialLogin('google', 'token-fails')).location), '/login?socialError=PROVIDER_ERROR');
  });

  test('이용 제한 회원: 소셜 로그인 거부', async () => {
    const { user } = await firstLogin('kakao', 'k-restrict-1', kakaoProfile(5005, 'restrict@example.com'));
    await db.query("UPDATE `user` SET account_status = 'RESTRICTED', restricted_at = NOW(3) WHERE id = ?", [user.id]);
    profiles.set('k-restrict-2', kakaoProfile(5005, 'restrict@example.com'));
    assert.equal(hashOf((await socialLogin('kakao', 'k-restrict-2')).location), '/login?socialError=ACCOUNT_RESTRICTED');
  });

  test('위변조: state 쿠키를 고치면 STATE_MISMATCH, 가입되지 않음', async () => {
    profiles.set('k-tamper', kakaoProfile(6006, 'tamper@example.com'));
    const cookies = jar();
    const start = await request(cookies, 'GET', '/auth/social/kakao/start');
    const state = new URL(start.headers.get('location')).searchParams.get('state');
    cookies.set('playon_oauth', encodeURIComponent('s:j:' + JSON.stringify({ provider: 'kakao', state, codeVerifier: null }) + '.fakesignature'));
    const callback = await request(cookies, 'GET', `/auth/social/kakao/callback?code=k-tamper&state=${state}`);
    assert.equal(hashOf(callback.headers.get('location')), '/login?socialError=STATE_MISMATCH');
    const [[{ n }]] = await db.query("SELECT COUNT(*) AS n FROM `user` WHERE email = 'tamper@example.com'");
    assert.equal(n, 0);
  });

  test('없어진 API: 약관 동의 화면용 API는 더 이상 없음', async () => {
    assert.equal((await request(jar(), 'GET', '/auth/social/pending')).status, 404);
    assert.equal((await request(jar(), 'POST', '/auth/social/complete', { terms: true, privacy: true })).status, 404);
  });

  test('토큰 요청: 서버에서만 client_secret 사용, 구글은 PKCE code_verifier 포함', async () => {
    profiles.set('g-pkce', googleProfile('g-7007', 'pkce@example.com'));
    providerCalls.length = 0;
    await socialLogin('google', 'g-pkce');
    const tokenCall = providerCalls.find(call => call.url === 'https://oauth2.googleapis.com/token');
    const form = new URLSearchParams(tokenCall.body);
    assert.equal(form.get('client_secret'), 'google-test-secret');
    assert.ok(form.get('code_verifier')?.length >= 43);
    assert.equal(form.get('redirect_uri'), settings.google.redirectUri);
  });
});
