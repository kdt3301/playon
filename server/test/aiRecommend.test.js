import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createTestDb } from './helpers/testDb.js';
import { startServer, ORIGIN } from './helpers/api.js';
import {
  createAiRecommendService,
  parseNaturalQuery,
} from '../src/services/aiRecommendService.js';

describe('aiRecommendService 1차 자연어 파서 단위 테스트', () => {
  test('영등포구 + 퇴근 후 + 수영/헬스 + 다둥이 할인 조건을 정확히 추출', () => {
    const parsed = parseNaturalQuery('영등포구 근처에서 퇴근 후 수영이랑 헬스 같이 할 수 있고 다둥이 할인되는 곳 추천해줘');
    assert.deepEqual(parsed.regions, ['영등포구']);
    assert.ok(parsed.sports.includes('수영'));
    assert.ok(parsed.sports.includes('헬스'));
    assert.ok(parsed.timePrefs.includes('EVENING'));
    assert.ok(parsed.discounts.includes('다둥이·다자녀'));
    assert.equal(parsed.wantsAnyDiscount, true);
  });

  test('안양 평촌 + 파크골프/클라이밍 + 주말 강좌 파싱 시 골프 오탐 방지', () => {
    const parsed = parseNaturalQuery('안양 평촌에서 주말에 클라이밍이나 파크골프 배울 수 있는 곳');
    assert.ok(parsed.regions.includes('안양시'));
    assert.ok(parsed.regions.includes('동안구'));
    assert.ok(parsed.sports.includes('클라이밍'));
    assert.ok(parsed.sports.includes('파크골프'));
    assert.ok(!parsed.sports.includes('골프'));
    assert.ok(parsed.timePrefs.includes('WEEKEND'));
    assert.ok(parsed.intents.includes('PROGRAM'));
  });

  test('중랑구 질의 시 중구 오탐 방지 및 시설 대관 의도 추출', () => {
    const parsed = parseNaturalQuery('중랑구에서 저녁에 배드민턴 코트 대관할 곳');
    assert.deepEqual(parsed.regions, ['중랑구']);
    assert.ok(!parsed.regions.includes('중구'));
    assert.deepEqual(parsed.sports, ['배드민턴']);
    assert.ok(parsed.timePrefs.includes('EVENING'));
    assert.ok(parsed.intents.includes('FACILITY'));
  });
});

// ── 통합 테스트 (Express + 로컬 테스트 MySQL playon_test_ai_rec) ────
const { db, skip } = await createTestDb('ai_rec');
let api, noKeyApi;
let geminiCalls = 0;
let mockBehavior = 'normal';

const mockRecommender = createAiRecommendService({
  apiKey: 'mock-key',
  generateContent: async () => {
    geminiCalls += 1;
    if (mockBehavior === '429') {
      const err = new Error('RESOURCE_EXHAUSTED');
      err.status = 429;
      throw err;
    }
    if (mockBehavior === 'hallucinate_mix') {
      // 실제 DB 후보 1개 + 존재하지 않는 환각 ID 1개를 섞어 반환
      return {
        text: JSON.stringify({
          summary: '영등포구에서 퇴근 후 수영·헬스와 다둥이 감면이 가능한 센터를 선별했습니다.',
          recommendations: [
            {
              centerId: 'rec-ydp-1',
              reason: '영등포구에 위치하며 평일 22시까지 수영과 헬스를 함께 이용할 수 있고 다둥이 30% 감면을 지원합니다.',
              matchedTags: ['영등포구', '수영·헬스', '다둥이 할인'],
            },
            {
              centerId: 'hallucinated-fake-center-999',
              reason: '존재하지 않는 가짜 센터입니다.',
              matchedTags: ['가짜'],
            },
          ],
        }),
      };
    }
    if (mockBehavior === 'all_hallucinated') {
      return {
        text: JSON.stringify({
          summary: '가짜만 반환 테스트',
          recommendations: [
            { centerId: 'fake-1', reason: '가짜', matchedTags: [] },
          ],
        }),
      };
    }
    return {
      text: JSON.stringify({
        summary: '조건에 가장 잘 맞는 센터를 추천합니다.',
        recommendations: [
          {
            centerId: 'rec-ay-1',
            reason: '안양시에 위치하며 클라이밍과 파크골프를 모두 즐길 수 있습니다.',
            matchedTags: ['안양시', '클라이밍', '파크골프'],
          },
        ],
      }),
    };
  },
});

before(async () => {
  if (skip) return;
  api = await startServer(db, { aiRecommender: mockRecommender });
  noKeyApi = await startServer(db, { config: { gemini: { apiKey: '', model: 'gemini-2.5-flash' } } });

  const admin = await api.loginAs('ADMIN', '추천 관리자');
  const owner = await api.loginAs('CENTER_OPERATOR', '추천 운영자');

  const centers = [
    ['rec-ydp-1', '영등포 제1스포츠센터', '서울특별시 영등포구', '서울특별시 영등포구 신풍로 1', 37.5133, 126.9061, '평일 06:00 ~ 22:00 / 주말 09:00 ~ 18:00', '06:00 ~ 22:00', '09:00 ~ 18:00'],
    ['rec-ydp-2', '영등포 야외 테니스장', '서울특별시 영등포구', '서울특별시 영등포구 국회대로 20', 37.5260, 126.8960, '평일 06:00 ~ 22:00 / 주말 06:00 ~ 22:00', '06:00 ~ 22:00', '06:00 ~ 22:00'],
    ['rec-ay-1', '안양새물공원 체육시설', '경기도 안양시 만안구', '경기도 안양시 만안구 석천로 1', 37.4169, 126.8907, '평일 06:00 ~ 22:00 / 주말 06:00 ~ 22:00', '06:00 ~ 22:00', '06:00 ~ 22:00'],
  ];

  for (const c of centers) {
    await db.query(
      `INSERT INTO center (id, name, region, address, latitude, longitude, operating_hours, weekday_hours, weekend_hours, approval_status, operation_status, business_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'APPROVED', 'ACTIVE', 'OPEN')`,
      c,
    );
    await db.query(
      `INSERT INTO center_operator (id, user_id, center_id, membership_status, granted_by) VALUES (?, ?, ?, 'ACTIVE', ?)`,
      [`op-${c[0]}`, owner.id, c[0], admin.id],
    );
  }

  await db.query(
    `INSERT INTO center_sport (center_id, sport) VALUES
      ('rec-ydp-1', '수영'), ('rec-ydp-1', '헬스'),
      ('rec-ydp-2', '테니스'),
      ('rec-ay-1', '클라이밍'), ('rec-ay-1', '파크골프')`,
  );
  await db.query(
    `INSERT INTO center_discounts (id, center_id, target_group, discount_rate, required_docs, is_instant_discount, details, display_order)
     VALUES ('d-ydp-1', 'rec-ydp-1', '다둥이 행복카드 소지자', '30%', '다둥이카드', TRUE, '2자녀 이상 30% 감면', 1)`,
  );
  await db.query(
    `INSERT INTO program (id, center_id, name, sport, description, fee, start_date, end_date, start_time, end_time, capacity, application_start, application_end, application_type, visibility, recruitment_control, restricted, created_by, updated_by)
     VALUES ('p-ydp-1', 'rec-ydp-1', '퇴근 후 성인 수영반', '수영', '저녁 수영', 62000, CURDATE(), DATE_ADD(CURDATE(), INTERVAL 30 DAY), '19:30:00', '20:20:00', 20, NOW(3), DATE_ADD(NOW(3), INTERVAL 10 DAY), 'DIRECT', 'PUBLIC', 'ACTIVE', FALSE, ?, ?)`,
    [owner.id, owner.id],
  );
});

after(async () => {
  if (skip) return;
  await api.close();
  await noKeyApi.close();
  await db.end();
});

describe('POST /api(/v1)/ai/recommend-centers 2단계 추천 통합 테스트', { skip }, () => {
  test('비로그인 게스트 접근 허용 + 요청당 Gemini 1회 호출 + 환각 centerId 원천 차단 + 실제 DB 데이터 매핑', async () => {
    geminiCalls = 0;
    mockBehavior = 'hallucinate_mix';

    const res = await api.call('POST', '/ai/recommend-centers', {
      body: {
        query: '영등포구 근처에서 퇴근 후 수영이랑 헬스 같이 할 수 있고 다둥이 할인되는 곳 추천해줘',
        latitude: 37.5263,
        longitude: 126.8962,
        radiusKm: 10,
      },
    });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(geminiCalls, 1, '요청당 Gemini 호출은 정확히 1회여야 함');
    // 환각 centerId는 폐기되고 실제 존재하는 rec-ydp-1만 반환
    assert.equal(res.body.recommendations.length, 1);
    const rec = res.body.recommendations[0];
    assert.equal(rec.centerId, 'rec-ydp-1');
    assert.equal(rec.name, '영등포 제1스포츠센터');
    assert.deepEqual(rec.sports, ['수영', '헬스']);
    assert.equal(rec.discounts[0].discountRate, '30%');
    assert.equal(typeof rec.distanceKm, 'number');
    assert.equal(rec.programs[0].name, '퇴근 후 성인 수영반');
    assert.deepEqual(res.body.parsedFilters.regions, ['영등포구']);
  });

  test('/api/ai/recommend-centers 단축 경로 동작 및 전체 환각 시 실제 DB 후보로 안전 복구', async () => {
    geminiCalls = 0;
    mockBehavior = 'all_hallucinated';

    const { createApp } = await import('../src/app.js');
    const app = createApp({ db, config: { clientOrigins: [ORIGIN] }, aiRecommender: mockRecommender });
    const server = await new Promise(resolve => { const s = app.listen(0, () => resolve(s)); });
    const url = `http://127.0.0.1:${server.address().port}/api/ai/recommend-centers`;
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { Origin: ORIGIN, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: '안양에서 클라이밍 할 수 있는 곳' }),
      });
      const data = await resp.json();
      assert.equal(resp.status, 200, JSON.stringify(data));
      assert.equal(geminiCalls, 1);
      assert.ok(data.recommendations.length >= 1);
      assert.equal(data.recommendations[0].centerId, 'rec-ay-1');
    } finally {
      await new Promise(resolve => server.close(resolve));
    }
  });

  test('입력값 검증(400), Gemini 429(Rate Limit), GEMINI_API_KEY 미설정(503)', async () => {
    // 1. 짧은 질문 400
    assert.equal((await api.call('POST', '/ai/recommend-centers', { body: { query: '수' } })).status, 400);
    // 2. 잘못된 위도 400
    assert.equal((await api.call('POST', '/ai/recommend-centers', { body: { query: '수영장 추천', latitude: 999, longitude: 127 } })).status, 400);
    // 3. 429 발생 시 500/429 오류 대신 1단계 MySQL 후보 폴백(isFallback: true)으로 200 반환
    mockBehavior = '429';
    const limited = await api.call('POST', '/ai/recommend-centers', { body: { query: '영등포 수영장 추천해줘' } });
    assert.equal(limited.status, 200, JSON.stringify(limited.body));
    assert.equal(limited.body.isFallback, true);
    assert.ok(limited.body.recommendations.length >= 1);
    assert.equal(limited.body.recommendations[0].centerId, 'rec-ydp-1');
    // 4. GEMINI_API_KEY 미설정 503
    const noKey = await noKeyApi.call('POST', '/ai/recommend-centers', { body: { query: '영등포 수영장 추천해줘' } });
    assert.equal(noKey.status, 503);
    assert.equal(noKey.body.error.message, 'AI 서비스 설정(GEMINI_API_KEY)이 필요합니다.');
  });

  test('위치 좌표 전달 시 radiusKm 미지정 기본값은 3km로 적용', async () => {
    geminiCalls = 0;
    mockBehavior = 'hallucinate_mix';
    const res = await api.call('POST', '/ai/recommend-centers', {
      body: {
        query: '영등포구 수영 헬스 추천',
        latitude: 37.5263,
        longitude: 126.8962,
      },
    });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.parsedFilters.radiusKm, 3);
  });
});
