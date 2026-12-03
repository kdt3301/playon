import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createTestDb } from './helpers/testDb.js';
import { startServer, ORIGIN } from './helpers/api.js';
import {
  createAiParserService,
  extractStructuredContentFromHtml,
  isPrivateIp,
  validatePublicUrl,
} from '../src/services/aiParserService.js';

// 유효한 최소 1x1 PNG 바이트 시그니처
const VALID_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);

const SAMPLE_DISCOUNT_HTML = `<!doctype html>
<html lang="ko">
<head>
  <title>구로구 체육시설 감면 안내</title>
  <style>.hide{display:none}</style>
  <script>console.log('ignored');</script>
</head>
<body>
  <nav>메뉴1 메뉴2</nav>
  <main>
    <h1>이용료 감면 기준</h1>
    <table>
      <caption>감면 대상 및 감면율</caption>
      <tr><th>대상자</th><th>감면율</th><th>필요서류</th><th>즉시감면</th></tr>
      <tr><td>국가유공자</td><td>50%</td><td>국가유공자증</td><td>O</td></tr>
      <tr><td>등록 장애인</td><td>50%</td><td>복지카드</td><td>O</td></tr>
    </table>
    <p>※ 모든 감면은 중복 적용이 불가하며 현장 결제 시 신분증을 지참해 주세요.</p>
  </main>
</body>
</html>`;

describe('aiParserService 단위 테스트', () => {
  test('HTML 정제: script/style/nav 제거 및 table 구조·안내 문구 보존', () => {
    const text = extractStructuredContentFromHtml(SAMPLE_DISCOUNT_HTML);
    assert.ok(text.includes('구로구 체육시설 감면 안내'));
    assert.ok(text.includes('| 국가유공자 | 50% | 국가유공자증 | O |'));
    assert.ok(text.includes('중복 적용이 불가'));
    assert.ok(!text.includes('console.log'));
    assert.ok(!text.includes('메뉴1'));
  });

  test('SSRF 방어: 로컬호스트·사설 IP·비허용 프로토콜 차단', async () => {
    assert.equal(isPrivateIp('127.0.0.1'), true);
    assert.equal(isPrivateIp('10.0.0.5'), true);
    assert.equal(isPrivateIp('172.16.0.1'), true);
    assert.equal(isPrivateIp('192.168.0.10'), true);
    assert.equal(isPrivateIp('169.254.169.254'), true);
    assert.equal(isPrivateIp('::1'), true);
    assert.equal(isPrivateIp('::ffff:127.0.0.1'), true);
    assert.equal(isPrivateIp('8.8.8.8'), false);

    for (const badUrl of [
      'http://localhost:4000/admin',
      'http://127.0.0.1:3307/',
      'http://169.254.169.254/latest/meta-data/',
      'http://192.168.1.10/discount',
      'file:///etc/passwd',
      'ftp://example.com/file',
    ]) {
      await assert.rejects(() => validatePublicUrl(badUrl), (err) => err.status === 400);
    }

    // DNS가 사설 IP로 풀리는 도메인도 차단
    await assert.rejects(
      () => validatePublicUrl('https://internal.example.com/page', {
        lookup: async () => [{ address: '10.20.30.40', family: 4 }],
      }),
      (err) => err.status === 400 && err.code === 'BLOCKED_URL',
    );
  });

  test('GEMINI_API_KEY 미설정 시 503 안내 반환', async () => {
    const service = createAiParserService({ apiKey: '' });
    await assert.rejects(
      () => service.parseDiscountsFromUrl('https://example.com/discounts'),
      (err) => err.status === 503 && err.message.includes('GEMINI_API_KEY'),
    );
    await assert.rejects(
      () => service.parseSchedulesFromImage({ buffer: VALID_PNG, mimeType: 'image/png', year: 2026, month: 12 }),
      (err) => err.status === 503 && err.message.includes('GEMINI_API_KEY'),
    );
  });

  test('Gemini 429(Quota/Rate Limit) 에러 시 429 친절한 메시지 변환', async () => {
    const rateLimited = createAiParserService({
      apiKey: 'mock-key',
      lookup: async () => [{ address: '93.184.216.34', family: 4 }],
      fetchImpl: async () => new Response(SAMPLE_DISCOUNT_HTML, {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      }),
      generateContent: async () => {
        const err = new Error('RESOURCE_EXHAUSTED: Quota exceeded');
        err.status = 429;
        throw err;
      },
    });

    await assert.rejects(
      () => rateLimited.parseDiscountsFromUrl('https://public.example.com/discount'),
      (err) => err.status === 429
        && err.code === 'AI_QUOTA_EXCEEDED'
        && err.message === '현재 AI 무료 호출 한도(토큰)를 일시적으로 초과했습니다. 약 1분 후 다시 시도해 주세요.',
    );
    await assert.rejects(
      () => rateLimited.parseSchedulesFromImage({ buffer: VALID_PNG, mimeType: 'image/png', year: 2026, month: 12 }),
      (err) => err.status === 429
        && err.code === 'AI_QUOTA_EXCEEDED'
        && err.message === '현재 AI 무료 호출 한도(토큰)를 일시적으로 초과했습니다. 약 1분 후 다시 시도해 주세요.',
    );
  });

  test('이미지 일정 파싱: 유효하지 않은 날짜 제외, 중복 제거, 정렬 및 경고 생성', async () => {
    const service = createAiParserService({
      apiKey: 'mock-key',
      generateContent: async ({ contents }) => {
        const textPart = contents[0].parts[0].text;
        assert.ok(textPart.includes('2026년 12월'));
        return {
          text: JSON.stringify({
            items: [
              { title: '신규회원 접수', schedule_type: 'NEW_REG', start_date: '2026-12-22', end_date: '2026-12-25', memo: '선착순' },
              { title: '정기 휴관일', schedule_type: 'HOLIDAY', start_date: '2026-12-06', end_date: '2026-12-06', memo: '' },
              { title: '정기 휴관일', schedule_type: 'HOLIDAY', start_date: '2026-12-06', end_date: '2026-12-06', memo: '' },
              { title: '불명확한 날짜', schedule_type: 'EVENT', start_date: '2026-02-30', end_date: '2026-02-30', memo: '' },
              { title: '역전된 기간', schedule_type: 'LOTTERY', start_date: '2026-12-28', end_date: '2026-12-20', memo: '' },
            ],
          }),
        };
      },
    });

    const result = await service.parseSchedulesFromImage({
      buffer: VALID_PNG,
      mimeType: 'image/png',
      year: 2026,
      month: 12,
    });
    assert.equal(result.items.length, 2);
    assert.equal(result.items[0].title, '정기 휴관일');
    assert.equal(result.items[0].start_date, '2026-12-06');
    assert.equal(result.items[1].title, '신규회원 접수');
    assert.equal(result.items[1].end_date, '2026-12-25');
    assert.ok(result.warnings.some(w => w.includes('2건')));
  });
});

// ── 통합 테스트 (Express + 로컬 테스트 MySQL playon_test_center_ai) ──
const { db, skip } = await createTestDb('center_ai');
let api, noKeyApi, admin, owner, otherOperator, member;
const centerId = 'center-ai-empty-1';
let mockMode = 'ok';

const mockAiParser = createAiParserService({
  apiKey: 'mock-key',
  lookup: async () => [{ address: '93.184.216.34', family: 4 }],
  fetchImpl: async () => new Response(SAMPLE_DISCOUNT_HTML, {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8' },
  }),
  generateContent: async ({ contents }) => {
    if (mockMode === '429') {
      const err = new Error('429 Too Many Requests');
      err.status = 429;
      throw err;
    }
    if (typeof contents === 'string' && contents.includes('체육시설 기본 정보를 정확하게 추출')) {
      return {
        text: JSON.stringify({
          name: '봉은테니스장',
          address: '서울특별시 강남구 삼성동 75',
          detailAddress: '지상 1층',
          phone: '02-2176-0890',
          weekdayHours: '06:00~22:00',
          weekendHours: '06:00~22:00',
          closedDays: '매월 첫째 월요일',
          sports: ['테니스 코트', '배드민턴'],
          description: '강남구 삼성동에 위치한 공공 테니스장입니다.',
          facilities: '테니스 코트 4면, 사무실, 탈의실',
        }),
      };
    }
    if (typeof contents === 'string') {
      return {
        text: JSON.stringify({
          items: [
            {
              target_group: '국가유공자',
              discount_rate: '50%',
              required_docs: '국가유공자증',
              is_instant_discount: true,
              details: '',
            },
            {
              target_group: '등록 장애인',
              discount_rate: '50%',
              required_docs: '',
              is_instant_discount: false,
              details: '동반 1인 포함',
            },
          ],
          note: '모든 감면은 중복 적용이 불가합니다.',
        }),
      };
    }
    return {
      text: JSON.stringify({
        items: [
          { title: '정기 휴관일', schedule_type: 'HOLIDAY', start_date: '2026-12-06', end_date: '2026-12-06', memo: '첫째 주 일요일' },
          { title: '기존회원 재등록', schedule_type: 'EXISTING_REG', start_date: '2026-12-16', end_date: '2026-12-19', memo: '' },
        ],
      }),
    };
  },
});

async function postMultipart(baseApiUrl, path, { fileBuffer, fileName = 'schedule.png', mimeType = 'image/png', fields = {}, cookie } = {}) {
  const form = new FormData();
  if (fileBuffer) {
    form.append('image', new Blob([fileBuffer], { type: mimeType }), fileName);
  }
  for (const [k, v] of Object.entries(fields)) {
    form.append(k, String(v));
  }
  const headers = { Origin: ORIGIN };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${baseApiUrl}${path}`, { method: 'POST', headers, body: form });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

before(async () => {
  if (skip) return;
  api = await startServer(db, { aiParser: mockAiParser });
  noKeyApi = await startServer(db, { config: { gemini: { apiKey: '', model: 'gemini-2.5-flash' } } });

  admin = await api.loginAs('ADMIN', 'AI 관리자');
  owner = await api.loginAs('CENTER_OPERATOR', 'AI 담당 운영자');
  otherOperator = await api.loginAs('CENTER_OPERATOR', 'AI 타인 운영자');
  member = await api.loginAs('USER', 'AI 일반 회원');

  await db.query(
    `INSERT INTO center (id, name, region, address, operating_hours, approval_status, operation_status, business_status)
     VALUES (?, '시연용 AI 테스트 센터', '서울특별시 구로구', '서울특별시 구로구 경인로 1', '평일 06:00 ~ 22:00', 'APPROVED', 'ACTIVE', 'OPEN')`,
    [centerId],
  );
  await db.query(
    `INSERT INTO center_operator (id, user_id, center_id, membership_status, granted_by)
     VALUES (?, ?, ?, 'ACTIVE', ?)`,
    [`op-${centerId}`, owner.id, centerId, admin.id],
  );
});

after(async () => {
  if (skip) return;
  await api.close();
  await noKeyApi.close();
  await db.end();
});

describe('센터 AI 자동 입력 API 통합 테스트 (/api/v1 & /api)', { skip }, () => {
  test('권한 검증: 비로그인 401, 일반 회원 403, 타인 운영자 403', async () => {
    const body = { url: 'https://public.example.com/discount' };
    assert.equal((await api.call('POST', `/centers/${centerId}/ai/parse-discounts-url`, { body })).status, 401);
    assert.equal((await api.call('POST', `/centers/${centerId}/ai/parse-discounts-url`, { cookie: member.cookie, body })).status, 403);
    assert.equal((await api.call('POST', `/centers/${centerId}/ai/parse-discounts-url`, { cookie: otherOperator.cookie, body })).status, 403);
  });

  test('URL 기반 할인·혜택 추출 성공 (DB 미변경 확인 + /api 단축 경로 + SSRF/429/503 처리)', async () => {
    mockMode = 'ok';
    const res = await api.call('POST', `/centers/${centerId}/ai/parse-discounts-url`, {
      cookie: owner.cookie,
      body: { url: 'https://public.example.com/discount' },
    });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.items.length, 2);
    assert.equal(res.body.items[0].target_group, '국가유공자');
    assert.equal(res.body.items[0].is_instant_discount, true);
    assert.equal(res.body.items[1].required_docs, '');
    assert.equal(res.body.note, '모든 감면은 중복 적용이 불가합니다.');
    assert.equal(res.body.sourceUrl, 'https://public.example.com/discount');
    assert.ok(Array.isArray(res.body.warnings));

    // AI 분석만으로는 DB에 저장되지 않음 (운영자 검토 후 확정 저장 원칙)
    const beforeSave = await api.call('GET', `/centers/${centerId}/discounts`);
    assert.equal(beforeSave.body.items.length, 0);
    assert.equal(beforeSave.body.note, '');

    // SSRF 차단
    const ssrf = await api.call('POST', `/centers/${centerId}/ai/parse-discounts-url`, {
      cookie: owner.cookie,
      body: { url: 'http://127.0.0.1:4000/internal' },
    });
    assert.equal(ssrf.status, 400);
    assert.equal(ssrf.body.error.code, 'BLOCKED_URL');

    // 429 Rate Limit 에러 전달 (통합 에러 코드 AI_QUOTA_EXCEEDED)
    mockMode = '429';
    const limited = await api.call('POST', `/centers/${centerId}/ai/parse-discounts-url`, {
      cookie: owner.cookie,
      body: { url: 'https://public.example.com/discount' },
    });
    assert.equal(limited.status, 429);
    assert.equal(limited.body.errorCode, 'AI_QUOTA_EXCEEDED');
    assert.equal(limited.body.error.code, 'AI_QUOTA_EXCEEDED');
    assert.equal(limited.body.error.message, '현재 AI 무료 호출 한도(토큰)를 일시적으로 초과했습니다. 약 1분 후 다시 시도해 주세요.');
    mockMode = 'ok';

    // 센터 기본 정보 자동 추출 API (일반회원 USER도 호출 가능, 비로그인 401)
    assert.equal((await api.call('POST', '/ai/parse-center-info', { body: { url: 'https://public.example.com/info' } })).status, 401);
    const centerInfoRes = await api.call('POST', '/ai/parse-center-info', {
      cookie: member.cookie,
      body: { url: 'https://public.example.com/info' },
    });
    assert.equal(centerInfoRes.status, 200, JSON.stringify(centerInfoRes.body));
    assert.equal(centerInfoRes.body.name, '봉은테니스장');
    assert.equal(centerInfoRes.body.address, '서울특별시 강남구 삼성동 75');
    assert.equal(centerInfoRes.body.phone, '02-2176-0890');
    assert.equal(centerInfoRes.body.weekdayHours, '06:00 ~ 22:00');
    assert.deepEqual(centerInfoRes.body.sports, ['테니스', '배드민턴']);

    // GEMINI_API_KEY 미설정 서버는 503 + AI_AUTH_ERROR 반환
    const noKeyRes = await noKeyApi.call('POST', `/centers/${centerId}/ai/parse-discounts-url`, {
      cookie: owner.cookie,
      body: { url: 'https://public.example.com/discount' },
    });
    assert.equal(noKeyRes.status, 503);
    assert.equal(noKeyRes.body.errorCode, 'AI_AUTH_ERROR');
    assert.equal(noKeyRes.body.error.message, 'AI 서비스 설정(GEMINI_API_KEY)이 필요합니다.');
  });

  test('이미지 기반 월간 일정 추출 성공 (multipart + 매직 바이트 검증 + /api 단축 경로)', async () => {
    mockMode = 'ok';
    // /api/centers/:centerId/ai/parse-schedules-image 단축 경로도 함께 확인하기 위해 포트 추출
    const probe = await api.call('GET', `/centers/${centerId}/discounts`);
    assert.equal(probe.status, 200);

    // 잘못된 MIME 업로드 차단
    const fakeRes = await api.call('POST', `/centers/${centerId}/ai/parse-schedules-image`, {
      cookie: owner.cookie,
      body: {},
    });
    assert.equal(fakeRes.status, 400);

    // 실제 multipart 요청을 테스트하기 위해 임시 서버 포트 직접 사용
    const { createApp } = await import('../src/app.js');
    const app = createApp({ db, config: { clientOrigins: [ORIGIN] }, aiParser: mockAiParser });
    const server = await new Promise(resolve => { const s = app.listen(0, () => resolve(s)); });
    const baseRoot = `http://127.0.0.1:${server.address().port}`;
    try {
      // 1) 정상 PNG 이미지 + /api 단축 경로
      const ok = await postMultipart(baseRoot, `/api/centers/${centerId}/ai/parse-schedules-image`, {
        fileBuffer: VALID_PNG,
        fileName: 'dec-2026.png',
        mimeType: 'image/png',
        fields: { year: 2026, month: 12 },
        cookie: owner.cookie,
      });
      assert.equal(ok.status, 200, JSON.stringify(ok.body));
      assert.equal(ok.body.items.length, 2);
      assert.equal(ok.body.items[0].schedule_type, 'HOLIDAY');
      assert.equal(ok.body.items[1].start_date, '2026-12-16');

      // 2) 위조된 매직 바이트(텍스트를 image/png로 위장) 차단
      const spoofed = await postMultipart(baseRoot, `/api/v1/centers/${centerId}/ai/parse-schedules-image`, {
        fileBuffer: Buffer.from('not-a-real-png-file'),
        fileName: 'fake.png',
        mimeType: 'image/png',
        cookie: owner.cookie,
      });
      assert.equal(spoofed.status, 400);

      // 3) 허용되지 않은 MIME(text/plain) 차단
      const wrongMime = await postMultipart(baseRoot, `/api/v1/centers/${centerId}/ai/parse-schedules-image`, {
        fileBuffer: Buffer.from('hello world'),
        fileName: 'note.txt',
        mimeType: 'text/plain',
        cookie: owner.cookie,
      });
      assert.equal(wrongMime.status, 400);

      // 4) 타인 운영자 차단
      const forbidden = await postMultipart(baseRoot, `/api/v1/centers/${centerId}/ai/parse-schedules-image`, {
        fileBuffer: VALID_PNG,
        fileName: 'dec.png',
        mimeType: 'image/png',
        cookie: otherOperator.cookie,
      });
      assert.equal(forbidden.status, 403);

      // 5) AI 분석만으로는 일정 DB에 저장되지 않음
      const beforeBulk = await api.call('GET', `/centers/${centerId}/schedules?year=2026&month=12`);
      assert.equal(beforeBulk.body.items.length, 0);

      // 6) 운영자 검토 후 기존 bulk API 호출 시 정상 DB 저장
      const saved = await api.call('POST', `/centers/${centerId}/schedules/bulk`, {
        cookie: owner.cookie,
        body: {
          items: ok.body.items.map(item => ({
            title: item.title,
            scheduleType: item.schedule_type,
            startDate: item.start_date,
            endDate: item.end_date,
            memo: item.memo,
          })),
        },
      });
      assert.equal(saved.status, 201);
      assert.equal(saved.body.count, 2);
    } finally {
      await new Promise(resolve => server.close(resolve));
    }
  });
});
