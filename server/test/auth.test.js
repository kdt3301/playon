import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { GUEST_COOKIE, hashToken, SESSION_COOKIE } from '../src/auth/sessions.js';
import { createTestDb } from './helpers/testDb.js';

// 실제 MySQL(로컬 Docker의 playon_test_auth)에 연결하는 인증 통합 테스트
const { db, skip } = await createTestDb('auth');
const ORIGIN = 'http://localhost:5173';
let server, base;

before(async () => {
  if (skip) return;
  const app = createApp({ db, config: { clientOrigins: [ORIGIN] }, rateLimits: { login: { windowMinutes: 15, limit: 1000 }, public: { windowMinutes: 15, limit: 1000 } } });
  await new Promise(resolve => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
});
after(async () => {
  if (skip) return;
  await new Promise(resolve => server.close(resolve));
  await db.end();
});

async function call(method, path, { body, cookie, origin = ORIGIN } = {}) {
  const headers = { Origin: origin };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, setCookie: res.headers.get('set-cookie') };
}

const sessionCookie = setCookie => setCookie?.match(new RegExp(`${SESSION_COOKIE}=([^;]*)`))?.[0];
const guestCookie = setCookie => setCookie?.match(new RegExp(`${GUEST_COOKIE}=([^;]*)`))?.[0];

let seq = 0;
function member(overrides = {}) {
  seq += 1;
  return { name: '테스트회원', username: `member${seq}x`, email: `member${seq}@example.invalid`, password: 'password123', phone: '010-1234-5678', birthDate: '2000-01-01', terms: true, privacy: true, ...overrides };
}

async function signupAndLogin(overrides) {
  const input = member(overrides);
  const signup = await call('POST', '/auth/signup', { body: input });
  assert.equal(signup.status, 201);
  const login = await call('POST', '/auth/login', { body: { email: input.email, password: input.password } });
  assert.equal(login.status, 200);
  return { input, user: signup.body.user, cookie: sessionCookie(login.setCookie) };
}

describe('인증 (MySQL 통합)', { skip }, () => {
  test('회원가입: 회원과 약관 동의 2건 저장, 비밀번호는 해시로만 저장, role 주입 무시', async () => {
    const input = member({ role: 'ADMIN' });
    const res = await call('POST', '/auth/signup', { body: input });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.role, 'USER');
    assert.equal(res.body.user.email, input.email);
    assert.equal(res.setCookie, null, '가입 후 자동 로그인하지 않음');
    assert.ok(!JSON.stringify(res.body).includes('password'));

    const [[row]] = await db.query('SELECT password_hash FROM `user` WHERE id = ?', [res.body.user.id]);
    assert.match(row.password_hash, /^scrypt\$/);
    assert.ok(!row.password_hash.includes(input.password));
    const [consents] = await db.query('SELECT consent_type, consent_version FROM user_consent WHERE user_id = ?', [res.body.user.id]);
    assert.deepEqual(consents.map(c => c.consent_type).sort(), ['PRIVACY', 'TERMS']);
    assert.ok(consents.every(c => c.consent_version === '2026-11-01'));
  });

  test('회원가입: username 없이 이메일·비밀번호·닉네임으로 가입 및 email_verified_at 저장 후 즉시 로그인', async () => {
    const email = `no_username_${Date.now()}@example.invalid`;
    const res = await call('POST', '/auth/signup', {
      body: {
        name: '아이디없는회원',
        email,
        emailVerified: true,
        password: 'password123',
        terms: true,
        privacy: true,
      },
    });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.user.username, null);
    assert.equal(res.body.user.displayName, '아이디없는회원');
    assert.ok(res.body.user.emailVerifiedAt, '응답에 emailVerifiedAt 포함');

    const [[row]] = await db.query('SELECT username, email_verified_at FROM `user` WHERE id = ?', [res.body.user.id]);
    assert.equal(row.username, null);
    assert.ok(row.email_verified_at, 'DB email_verified_at 저장됨');

    const login = await call('POST', '/auth/login', { body: { email, password: 'password123' } });
    assert.equal(login.status, 200);
    assert.equal(login.body.user.id, res.body.user.id);
  });

  test('회원가입 차단: emailVerified가 false이면 400 반환', async () => {
    const res = await call('POST', '/auth/signup', {
      body: member({ username: undefined, emailVerified: false }),
    });
    assert.equal(res.status, 400);
    assert.ok(res.body.error.fieldErrors.email);
  });

  test('회원가입 입력 검증: 칸별 오류를 400으로 반환', async () => {
    const res = await call('POST', '/auth/signup', { body: member({ username: '1bad', password: 'short', terms: false, birthDate: '2999-01-01' }) });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_FAILED');
    for (const field of ['username', 'password', 'terms', 'birthDate']) assert.ok(res.body.error.fieldErrors[field], field);
  });

  test('중복 가입: 이메일은 대소문자 무시, 아이디도 중복이면 409', async () => {
    const input = member();
    assert.equal((await call('POST', '/auth/signup', { body: input })).status, 201);
    const sameEmail = await call('POST', '/auth/signup', { body: member({ email: input.email.toUpperCase() }) });
    assert.equal(sameEmail.status, 409);
    assert.ok(sameEmail.body.error.fieldErrors.email);
    const sameUsername = await call('POST', '/auth/signup', { body: member({ username: input.username.toUpperCase() }) });
    assert.equal(sameUsername.status, 409);
    assert.ok(sameUsername.body.error.fieldErrors.username);
  });

  test('아이디 중복 확인', async () => {
    const input = member();
    assert.deepEqual((await call('GET', `/auth/username-availability?username=${input.username}`)).body, { available: true });
    await call('POST', '/auth/signup', { body: input });
    assert.deepEqual((await call('GET', `/auth/username-availability?username=${input.username}`)).body, { available: false });
    assert.equal((await call('GET', '/auth/username-availability?username=1x')).status, 400);
  });

  test('로그인 실패: 없는 이메일과 틀린 비밀번호의 응답이 같음', async () => {
    const input = member();
    await call('POST', '/auth/signup', { body: input });
    const wrong = await call('POST', '/auth/login', { body: { email: input.email, password: 'wrong-password' } });
    const unknown = await call('POST', '/auth/login', { body: { email: 'nobody@example.invalid', password: 'wrong-password' } });
    assert.equal(wrong.status, 401);
    assert.deepEqual({ ...wrong.body.error, requestId: 0 }, { ...unknown.body.error, requestId: 0 });
  });

  test('로그인 성공: httpOnly·SameSite=Lax 세션 쿠키(만료일 없음), DB에는 토큰 해시만 저장', async () => {
    const input = member();
    await call('POST', '/auth/signup', { body: input });
    const res = await call('POST', '/auth/login', { body: { email: `  ${input.email.toUpperCase()} `, password: input.password } });
    assert.equal(res.status, 200);
    assert.match(res.setCookie, /HttpOnly/i);
    assert.match(res.setCookie, /SameSite=Lax/i);
    assert.doesNotMatch(res.setCookie, /Expires|Max-Age/i, '브라우저를 닫으면 끝나는 쿠키');
    const token = sessionCookie(res.setCookie).split('=')[1];
    const [[row]] = await db.query('SELECT token_hash, TIMESTAMPDIFF(MINUTE, NOW(3), expires_at) AS minutes_left FROM auth_session WHERE user_id = ?', [res.body.user.id]);
    assert.equal(row.token_hash, hashToken(token));
    assert.notEqual(row.token_hash, token);
    assert.ok(row.minutes_left >= 118 && row.minutes_left <= 120, '유휴 만료 2시간');
  });

  test('/auth/me: 비로그인은 user null, 로그인은 회원 정보', async () => {
    assert.deepEqual((await call('GET', '/auth/me')).body, { user: null });
    const { cookie, input } = await signupAndLogin();
    const me = await call('GET', '/auth/me', { cookie });
    assert.equal(me.body.user.email, input.email);
    assert.equal(me.body.user.username, input.username);
  });

  test('/me: 로그인 필요, 이름·전화번호 수정 가능, 이메일 변경 불가', async () => {
    assert.equal((await call('GET', '/me')).status, 401);
    const { cookie, input } = await signupAndLogin();
    const updated = await call('PATCH', '/me', { cookie, body: { displayName: '새이름', phone: '010-9999-8888', email: input.email } });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.displayName, '새이름');
    assert.equal(updated.body.phone, '010-9999-8888');
    const emailChange = await call('PATCH', '/me', { cookie, body: { email: 'other@example.invalid' } });
    assert.equal(emailChange.status, 400);
    assert.ok(emailChange.body.error.fieldErrors.email);
  });

  test('로그아웃: 세션 폐기 후 같은 쿠키로 접근 불가, 여러 번 호출해도 성공', async () => {
    const { cookie } = await signupAndLogin();
    const out = await call('POST', '/auth/logout', { cookie });
    assert.equal(out.status, 200);
    assert.match(out.setCookie, new RegExp(`${SESSION_COOKIE}=;`));
    assert.deepEqual((await call('GET', '/auth/me', { cookie })).body, { user: null });
    assert.equal((await call('POST', '/auth/logout', { cookie })).status, 200);
  });

  test('세션 만료와 연장: 만료 시각이 지나면 무효, 1분 이상 지난 요청은 2시간 연장', async () => {
    const { cookie, user } = await signupAndLogin();
    await db.query('UPDATE auth_session SET last_used_at = NOW(3) - INTERVAL 30 MINUTE, expires_at = NOW(3) + INTERVAL 90 MINUTE WHERE user_id = ?', [user.id]);
    await call('GET', '/auth/me', { cookie });
    const [[extended]] = await db.query('SELECT TIMESTAMPDIFF(MINUTE, NOW(3), expires_at) AS m FROM auth_session WHERE user_id = ?', [user.id]);
    assert.ok(extended.m >= 118, '요청 후 다시 2시간');
    // 3시간 전에 만들어져 1초 전에 만료된 세션으로 되돌림 (CHECK: expires_at > created_at 유지)
    await db.query('UPDATE auth_session SET created_at = NOW(3) - INTERVAL 3 HOUR, last_used_at = NOW(3) - INTERVAL 2 HOUR, expires_at = NOW(3) - INTERVAL 1 SECOND WHERE user_id = ?', [user.id]);
    assert.deepEqual((await call('GET', '/auth/me', { cookie })).body, { user: null });
  });

  test('이용 제한 회원: 로그인 거부, 기존 세션은 조회만 가능하고 기능 사용 불가', async () => {
    const { cookie, input, user } = await signupAndLogin();
    await db.query("UPDATE `user` SET account_status = 'RESTRICTED', restricted_at = NOW(3) WHERE id = ?", [user.id]);
    assert.equal((await call('POST', '/auth/login', { body: { email: input.email, password: input.password } })).status, 403);
    assert.equal((await call('GET', '/auth/me', { cookie })).body.user.accountStatus, 'RESTRICTED');
    const me = await call('GET', '/me', { cookie });
    assert.equal(me.status, 403);
    assert.equal(me.body.error.code, 'ACCOUNT_RESTRICTED');
  });

  test('CSRF 방어: 등록되지 않은 출처의 POST는 403', async () => {
    const res = await call('POST', '/auth/login', { body: { email: 'a@b.c', password: 'x' }, origin: 'https://evil.example' });
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'FORBIDDEN_ORIGIN');
  });

  test('원클릭 게스트 체험 로그인 및 센터 등록·수정·삭제 DB 미저장(previewOnly) 검증', async () => {
    const [[beforeUsers]] = await db.query('SELECT COUNT(*) AS cnt FROM `user`');
    const [[beforeApps]] = await db.query('SELECT COUNT(*) AS cnt FROM center_application');
    const [[beforeCenters]] = await db.query('SELECT COUNT(*) AS cnt FROM center');

    // 1. 원클릭 게스트 로그인: DB user/session 생성 없이 서명 쿠키 발급 + isGuest: true
    const loginRes = await call('POST', '/auth/guest-login', { body: {} });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.user.isGuest, true);
    assert.equal(loginRes.body.user.role, 'USER');
    assert.equal(loginRes.body.user.displayName, '게스트 체험');
    const gCookie = guestCookie(loginRes.setCookie);
    assert.ok(gCookie, '서명된 게스트 쿠키 발급');

    // 2. /auth/me 에서 isGuest: true 유지
    const me = await call('GET', '/auth/me', { cookie: gCookie });
    assert.equal(me.status, 200);
    assert.equal(me.body.user.isGuest, true);

    // 3. 센터 등록 신청 / 직접 POST / PATCH / DELETE 모두 200 previewOnly 반환 및 DB 미저장
    const appRes = await call('POST', '/center-applications', {
      cookie: gCookie,
      body: {
        name: '게스트 가짜 센터',
        representative: '게스트',
        contact: '010-9999-9999',
        address: '서울특별시 영등포구 국회대로 1',
        description: '테스트',
        sports: ['수영'],
        operatingHours: '평일 09:00 ~ 21:00',
        facilities: '수영장',
        latitude: 37.526,
        longitude: 126.896,
      },
    });
    assert.equal(appRes.status, 200);
    assert.equal(appRes.body.previewOnly, true);
    assert.equal(appRes.body.isGuestPreview, true);
    assert.equal(appRes.body.message, '게스트 체험 모드에서는 센터 정보가 실제 저장되지 않습니다.');

    const directPost = await call('POST', '/centers', { cookie: gCookie, body: { name: '직접 호출 가짜 센터' } });
    assert.equal(directPost.status, 200);
    assert.equal(directPost.body.previewOnly, true);

    const directPatch = await call('PATCH', '/centers/any-center', { cookie: gCookie, body: { name: '수정 시도' } });
    assert.equal(directPatch.status, 200);
    assert.equal(directPatch.body.previewOnly, true);

    const directDelete = await call('DELETE', '/centers/any-center', { cookie: gCookie });
    assert.equal(directDelete.status, 200);
    assert.equal(directDelete.body.previewOnly, true);

    // 4. 그 외 DB 변경(내 정보 수정 등)은 403 GUEST_PREVIEW_ONLY 차단
    const patchMe = await call('PATCH', '/me', { cookie: gCookie, body: { displayName: '변경시도' } });
    assert.equal(patchMe.status, 403);
    assert.equal(patchMe.body.error.code, 'GUEST_PREVIEW_ONLY');

    // 5. DB 오염 0건 확인
    const [[afterUsers]] = await db.query('SELECT COUNT(*) AS cnt FROM `user`');
    const [[afterApps]] = await db.query('SELECT COUNT(*) AS cnt FROM center_application');
    const [[afterCenters]] = await db.query('SELECT COUNT(*) AS cnt FROM center');
    assert.equal(afterUsers.cnt, beforeUsers.cnt);
    assert.equal(afterApps.cnt, beforeApps.cnt);
    assert.equal(afterCenters.cnt, beforeCenters.cnt);

    // 6. 게스트 로그아웃 후 /auth/me 는 null, 일반 회원 로그인은 정상 동작 (isGuest: false)
    const out = await call('POST', '/auth/logout', { cookie: gCookie });
    assert.equal(out.status, 200);
    const { cookie: normalCookie } = await signupAndLogin();
    const normalMe = await call('GET', '/auth/me', { cookie: normalCookie });
    assert.equal(normalMe.status, 200);
    assert.equal(normalMe.body.user.isGuest, false);
  });
});

describe('로그인 횟수 제한', { skip }, () => {
  test('제한을 넘으면 429 RATE_LIMITED', async () => {
    const app = createApp({ db, config: { clientOrigins: [ORIGIN] }, rateLimits: { login: { windowMinutes: 15, limit: 2 } } });
    const limited = await new Promise(resolve => { const s = app.listen(0, () => resolve(s)); });
    const url = `http://127.0.0.1:${limited.address().port}/api/v1/auth/login`;
    const attempt = () => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ORIGIN }, body: JSON.stringify({ email: 'x@example.invalid', password: 'wrong-pass' }) });
    assert.equal((await attempt()).status, 401);
    assert.equal((await attempt()).status, 401);
    const third = await attempt();
    assert.equal(third.status, 429);
    assert.equal((await third.json()).error.code, 'RATE_LIMITED');
    await new Promise(resolve => limited.close(resolve));
  });
});
