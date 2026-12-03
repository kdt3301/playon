import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { hashToken, SESSION_COOKIE } from '../src/auth/sessions.js';
import { cleanupExpiredGuestUsers } from '../src/services/guestCleanupService.js';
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

  test('원클릭 게스트 고유 임시 계정 발급 · 센터/내센터 등록 허용 · 민감 기능 차단 · 로그아웃 즉시 삭제 검증', async () => {
    // 0. 게스트가 '센터 등록'할 공개 센터 1건 준비
    const seedCenterId = `seed-center-guest-test-${Date.now()}`;
    await db.query(
      `INSERT INTO center (id, name, region, address, operating_hours)
       VALUES (?, '게스트 테스트용 공개센터', '서울특별시 영등포구', '서울특별시 영등포구 국회대로 999', '평일 09:00 ~ 21:00')`,
      [seedCenterId],
    );

    // 1. 게스트 2명 동시 원클릭 로그인 -> 서로 다른 고유 임시 계정 & 세션 쿠키 발급
    const login1 = await call('POST', '/auth/guest-login', { body: {} });
    const login2 = await call('POST', '/auth/guest-login', { body: {} });
    assert.equal(login1.status, 200);
    assert.equal(login2.status, 200);
    assert.equal(login1.body.user.isGuest, true);
    assert.equal(login2.body.user.isGuest, true);
    assert.notEqual(login1.body.user.id, login2.body.user.id, '게스트마다 고유 ID 발급');
    const cookie1 = sessionCookie(login1.setCookie);
    const cookie2 = sessionCookie(login2.setCookie);
    assert.ok(cookie1 && cookie2 && cookie1 !== cookie2);

    // 2. 게스트 1: 내 이용 센터 등록(/me/registered-centers) 및 내 센터 등록 신청(/center-applications) 허용
    const regRes = await call('POST', '/me/registered-centers', { cookie: cookie1, body: { centerId: seedCenterId } });
    assert.equal(regRes.status, 201);
    const appRes = await call('POST', '/center-applications', {
      cookie: cookie1,
      body: {
        name: '게스트 임시 체육센터',
        representative: '게스트',
        contact: '010-9999-9999',
        address: '서울특별시 영등포구 여의대로 123',
        description: '게스트 체험 등록 테스트',
        sports: ['수영'],
        operatingHours: '평일 09:00 ~ 21:00',
        facilities: '수영장',
        latitude: 37.526,
        longitude: 126.896,
      },
    });
    assert.equal(appRes.status, 201, JSON.stringify(appRes.body));
    const guestAppId = appRes.body.id;

    // 3. 게스트 2에게는 게스트 1의 데이터가 섞이지 않음
    const g2Apps = await call('GET', '/me/center-applications', { cookie: cookie2 });
    assert.equal(g2Apps.status, 200);
    assert.equal(g2Apps.body.items.length, 0);
    const g2Reg = await call('GET', '/me/registered-centers', { cookie: cookie2 });
    assert.equal(g2Reg.status, 200);
    assert.equal(g2Reg.body.items.length, 0);

    // 4. 민감 기능(회원정보 수정 PATCH /me, 관리자 기능 /admin/*)은 403 차단 유지
    const patchMe = await call('PATCH', '/me', { cookie: cookie1, body: { displayName: '변경시도' } });
    assert.equal(patchMe.status, 403);
    assert.equal(patchMe.body.error.code, 'GUEST_RESTRICTED');
    const adminReview = await call('POST', `/admin/center-applications/${guestAppId}/reviews`, {
      cookie: cookie1,
      body: { status: 'APPROVED' },
    });
    assert.equal(adminReview.status, 403);

    // 5. 게스트 1 로그아웃 시 연관 데이터(center_application, user_registered_center, auth_session)와 임시 user 즉시 삭제
    const out1 = await call('POST', '/auth/logout', { cookie: cookie1 });
    assert.equal(out1.status, 200);
    assert.equal(out1.body.cleanedGuest, true);

    const [[u1]] = await db.query('SELECT COUNT(*) AS cnt FROM `user` WHERE id = ?', [login1.body.user.id]);
    const [[a1]] = await db.query('SELECT COUNT(*) AS cnt FROM center_application WHERE owner_id = ?', [login1.body.user.id]);
    const [[r1]] = await db.query('SELECT COUNT(*) AS cnt FROM user_registered_center WHERE user_id = ?', [login1.body.user.id]);
    assert.equal(u1.cnt, 0);
    assert.equal(a1.cnt, 0);
    assert.equal(r1.cnt, 0);

    // 6. 미로그아웃 이탈 게스트 2: 생성 시각이 1시간 초과하면 cleanupExpiredGuestUsers가 자동 삭제
    await db.query('UPDATE `user` SET joined_at = NOW(3) - INTERVAL 65 MINUTE WHERE id = ?', [login2.body.user.id]);
    const sweep = await cleanupExpiredGuestUsers(db, { maxAgeMinutes: 60 });
    assert.ok(sweep.cleaned >= 1);
    const [[u2]] = await db.query('SELECT COUNT(*) AS cnt FROM `user` WHERE id = ?', [login2.body.user.id]);
    assert.equal(u2.cnt, 0);

    // 테스트용 시드 센터 정리
    await db.query('DELETE FROM center WHERE id = ?', [seedCenterId]);
  });

  test('HTTP EC2 배포(NODE_ENV=production + http://)에서는 Secure 쿠키 미부여, HTTPS에서만 Secure 부여', async () => {
    const httpApp = createApp({
      db,
      config: { isProduction: true, clientUrl: 'http://15.165.63.140', clientOrigins: ['http://15.165.63.140'] },
      rateLimits: { login: { windowMinutes: 15, limit: 100 }, public: { windowMinutes: 15, limit: 100 } },
    });
    const httpServer = await new Promise(resolve => { const s = httpApp.listen(0, () => resolve(s)); });
    try {
      const httpRes = await fetch(`http://127.0.0.1:${httpServer.address().port}/api/v1/auth/guest-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'http://15.165.63.140' },
        body: '{}',
      });
      const httpCookie = httpRes.headers.get('set-cookie') || '';
      assert.equal(httpRes.status, 200);
      assert.match(httpCookie, /SameSite=Lax/i);
      assert.doesNotMatch(httpCookie, /;\s*Secure\b/i, 'HTTP 배포에서는 Secure 플래그 없음');
      // 생성된 게스트 즉시 정리
      const c = sessionCookie(httpCookie);
      await fetch(`http://127.0.0.1:${httpServer.address().port}/api/v1/auth/logout`, {
        method: 'POST',
        headers: { Origin: 'http://15.165.63.140', Cookie: c },
      });
    } finally {
      await new Promise(resolve => httpServer.close(resolve));
    }

    const httpsApp = createApp({
      db,
      config: { isProduction: true, clientUrl: 'https://playon.example.com', clientOrigins: ['https://playon.example.com'] },
      rateLimits: { login: { windowMinutes: 15, limit: 100 }, public: { windowMinutes: 15, limit: 100 } },
    });
    const httpsServer = await new Promise(resolve => { const s = httpsApp.listen(0, () => resolve(s)); });
    try {
      const httpsRes = await fetch(`http://127.0.0.1:${httpsServer.address().port}/api/v1/auth/guest-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'https://playon.example.com' },
        body: '{}',
      });
      const httpsCookie = httpsRes.headers.get('set-cookie') || '';
      assert.equal(httpsRes.status, 200);
      assert.match(httpsCookie, /;\s*Secure\b/i, 'HTTPS 배포에서는 Secure 플래그 부여');
      const data = await httpsRes.json();
      await db.query('DELETE FROM auth_session WHERE user_id = ?', [data.user.id]);
      await db.query('DELETE FROM `user` WHERE id = ?', [data.user.id]);
    } finally {
      await new Promise(resolve => httpsServer.close(resolve));
    }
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
