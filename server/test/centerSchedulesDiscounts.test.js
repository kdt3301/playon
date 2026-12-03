import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createTestDb } from './helpers/testDb.js';
import { startServer } from './helpers/api.js';

// 센터 월간 일정 & 할인·혜택 API 통합 테스트 (로컬 MySQL playon_test_center_sd)
const { db, skip } = await createTestDb('center_sd');
let api, admin, owner, otherOperator, member;
const centerId = 'center-sd-1';
const emptyCenterId = 'center-sd-empty';

before(async () => {
  if (skip) return;
  api = await startServer(db);
  admin = await api.loginAs('ADMIN', '관리자');
  owner = await api.loginAs('CENTER_OPERATOR', '담당 운영자');
  otherOperator = await api.loginAs('CENTER_OPERATOR', '타인 운영자');
  member = await api.loginAs('USER', '일반 회원');

  for (const id of [centerId, emptyCenterId]) {
    await db.query(
      `INSERT INTO center (id, name, region, address, operating_hours, approval_status, operation_status, business_status)
       VALUES (?, ?, '서울특별시 영등포구', '서울특별시 영등포구 신풍로 1', '평일 06:00 ~ 22:00', 'APPROVED', 'ACTIVE', 'OPEN')`,
      [id, id === centerId ? '테스트 일정·할인 센터' : '빈 상태 시연 센터'],
    );
    await db.query(
      `INSERT INTO center_operator (id, user_id, center_id, membership_status, granted_by)
       VALUES (?, ?, ?, 'ACTIVE', ?)`,
      [`op-${id}`, owner.id, id, admin.id],
    );
  }
});

after(async () => {
  if (skip) return;
  await api.close();
  await db.end();
});

describe('센터 일정 관리 (center_schedules)', { skip }, () => {
  test('단건 등록·월 경계 겹침 조회·수정·삭제 및 소유권/권한 검증', async () => {
    // 1. 일반 회원·타인 운영자·비로그인 등록 차단
    assert.equal(
      (await api.call('POST', `/centers/${centerId}/schedules`, {
        body: { title: '비로그인', scheduleType: 'HOLIDAY', startDate: '2026-12-01', endDate: '2026-12-01' },
      })).status,
      401,
    );
    assert.equal(
      (await api.call('POST', `/centers/${centerId}/schedules`, {
        cookie: member.cookie,
        body: { title: '회원차단', scheduleType: 'HOLIDAY', startDate: '2026-12-01', endDate: '2026-12-01' },
      })).status,
      403,
    );
    assert.equal(
      (await api.call('POST', `/centers/${centerId}/schedules`, {
        cookie: otherOperator.cookie,
        body: { title: '타인운영자', scheduleType: 'HOLIDAY', startDate: '2026-12-01', endDate: '2026-12-01' },
      })).status,
      403,
    );

    // 2. 유효성 검증: 잘못된 유형 / 시작일 > 종료일
    const bad = await api.call('POST', `/centers/${centerId}/schedules`, {
      cookie: owner.cookie,
      body: { title: '', scheduleType: 'UNKNOWN', startDate: '2026-12-20', endDate: '2026-12-10' },
    });
    assert.equal(bad.status, 400);
    assert.ok(bad.body.error.fieldErrors.title);
    assert.ok(bad.body.error.fieldErrors.scheduleType);
    assert.ok(bad.body.error.fieldErrors.endDate);

    // 3. 단건 등록 (하루짜리 휴관일 + 월말~익월초 걸치는 기간 접수 일정)
    const hol = await api.call('POST', `/centers/${centerId}/schedules`, {
      cookie: owner.cookie,
      body: { title: '정기 휴관일', scheduleType: 'HOLIDAY', startDate: '2026-12-15', endDate: '2026-12-15', memo: '시설 방역' },
    });
    assert.equal(hol.status, 201, JSON.stringify(hol.body));
    assert.equal(hol.body.scheduleType, 'HOLIDAY');
    assert.equal(hol.body.memo, '시설 방역');

    const cross = await api.call('POST', `/centers/${centerId}/schedules`, {
      cookie: owner.cookie,
      body: { title: '신규회원 접수', scheduleType: 'NEW_REG', startDate: '2026-12-29', endDate: '2027-01-03', memo: '연말연시 접수' },
    });
    assert.equal(cross.status, 201);

    // 4. 월별 조회: 12월에는 2건, 1월에는 걸친 기간 일정 1건 반환
    const dec = await api.call('GET', `/centers/${centerId}/schedules?year=2026&month=12`);
    assert.equal(dec.status, 200);
    assert.deepEqual(dec.body.items.map(r => r.id), [hol.body.id, cross.body.id]);

    const jan = await api.call('GET', `/centers/${centerId}/schedules?year=2027&month=1`);
    assert.equal(jan.status, 200);
    assert.deepEqual(jan.body.items.map(r => r.id), [cross.body.id]);

    // 5. /api/centers/:id/schedules 단축 경로도 동일 동작
    const compat = await api.download(`/api/centers/${centerId}/schedules?year=2026&month=12`);
    assert.equal(compat.status, 200);
    assert.equal(JSON.parse(compat.bytes.toString('utf8')).items.length, 2);

    // 6. 수정 (PUT / PATCH)
    const updated = await api.call('PUT', `/centers/${centerId}/schedules/${hol.body.id}`, {
      cookie: owner.cookie,
      body: { title: '임시 휴관일 변경', scheduleType: 'EVENT', startDate: '2026-12-16', endDate: '2026-12-17', memo: '수정됨' },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.title, '임시 휴관일 변경');
    assert.equal(updated.body.scheduleType, 'EVENT');
    assert.equal(updated.body.endDate, '2026-12-17');

    // 7. 삭제
    const del = await api.call('DELETE', `/centers/${centerId}/schedules/${hol.body.id}`, { cookie: owner.cookie });
    assert.equal(del.status, 200);
    assert.equal(del.body.deleted, true);

    const afterDel = await api.call('GET', `/centers/${centerId}/schedules?year=2026&month=12`);
    assert.equal(afterDel.body.items.length, 1);
  });

  test('일괄 등록(bulk) + replaceMonth 및 빈 센터 조회', async () => {
    const bulk = await api.call('POST', `/centers/${centerId}/schedules/bulk`, {
      cookie: owner.cookie,
      body: {
        replaceMonth: { year: 2026, month: 12 },
        items: [
          { title: '기존회원 접수', scheduleType: 'EXISTING_REG', startDate: '2026-12-16', endDate: '2026-12-19', memo: 'AI 추출' },
          { title: '추첨 발표', scheduleType: 'LOTTERY', startDate: '2026-12-26', endDate: '2026-12-26' },
        ],
      },
    });
    assert.equal(bulk.status, 201, JSON.stringify(bulk.body));
    assert.equal(bulk.body.count, 2);

    const dec = await api.call('GET', `/centers/${centerId}/schedules?year=2026&month=12`);
    assert.equal(dec.body.items.length, 2);

    // 빈 센터는 items: [] 반환
    const empty = await api.call('GET', `/centers/${emptyCenterId}/schedules?year=2026&month=12`);
    assert.equal(empty.status, 200);
    assert.deepEqual(empty.body.items, []);
  });
});

describe('센터 할인·혜택 관리 (center_discounts + discount_note)', { skip }, () => {
  test('행 추가·수정·삭제, 추가 안내 문구 저장, 일괄 저장(bulk) 및 빈 상태 조회', async () => {
    // 1. 빈 센터 초기 조회
    const emptyRes = await api.call('GET', `/centers/${emptyCenterId}/discounts`);
    assert.equal(emptyRes.status, 200);
    assert.deepEqual(emptyRes.body.items, []);
    assert.equal(emptyRes.body.note, '');

    // 2. 타인 운영자 차단
    assert.equal(
      (await api.call('POST', `/centers/${centerId}/discounts`, {
        cookie: otherOperator.cookie,
        body: { targetGroup: '국가유공자', discountRate: '50%' },
      })).status,
      403,
    );

    // 3. 단건 추가 ('O' / '-' 문자열 및 boolean 모두 지원)
    const row1 = await api.call('POST', `/centers/${centerId}/discounts`, {
      cookie: owner.cookie,
      body: {
        targetGroup: '국가유공자',
        discountRate: '50%',
        requiredDocs: '국가유공자증',
        isInstantDiscount: 'O',
        details: '본인 및 유족 감면',
      },
    });
    assert.equal(row1.status, 201, JSON.stringify(row1.body));
    assert.equal(row1.body.isInstantDiscount, true);
    assert.equal(row1.body.displayOrder, 1);

    const row2 = await api.call('POST', `/centers/${centerId}/discounts`, {
      cookie: owner.cookie,
      body: {
        targetGroup: '기초생활수급자',
        discountRate: '50%',
        requiredDocs: '수급자증명서',
        isInstantDiscount: '-',
        details: '안내데스크 확인',
      },
    });
    assert.equal(row2.status, 201);
    assert.equal(row2.body.isInstantDiscount, false);
    assert.equal(row2.body.displayOrder, 2);

    // 4. 수정
    const edited = await api.call('PUT', `/centers/${centerId}/discounts/${row2.body.id}`, {
      cookie: owner.cookie,
      body: {
        targetGroup: '기초생활수급자·차상위',
        discountRate: '50%',
        requiredDocs: '수급자증명서·차상위확인서',
        isInstantDiscount: true,
        details: '현장 확인 후 즉시 적용',
      },
    });
    assert.equal(edited.status, 200);
    assert.equal(edited.body.targetGroup, '기초생활수급자·차상위');
    assert.equal(edited.body.isInstantDiscount, true);

    // 5. 추가 안내 문구 저장
    const noteRes = await api.call('PUT', `/centers/${centerId}/discounts/note`, {
      cookie: owner.cookie,
      body: { note: '중복 할인은 불가합니다.' },
    });
    assert.equal(noteRes.status, 200);
    assert.equal(noteRes.body.note, '중복 할인은 불가합니다.');

    // 6. 공개 조회 (/api/v1 및 /api 단축 경로 모두 확인)
    const list = await api.call('GET', `/centers/${centerId}/discounts`);
    assert.equal(list.status, 200);
    assert.equal(list.body.items.length, 2);
    assert.equal(list.body.note, '중복 할인은 불가합니다.');

    const compat = await api.download(`/api/centers/${centerId}/discounts`);
    assert.equal(compat.status, 200);
    assert.equal(JSON.parse(compat.bytes.toString('utf8')).items.length, 2);

    // 7. 행 삭제
    const del = await api.call('DELETE', `/centers/${centerId}/discounts/${row1.body.id}`, { cookie: owner.cookie });
    assert.equal(del.status, 200);
    assert.equal((await api.call('GET', `/centers/${centerId}/discounts`)).body.items.length, 1);

    // 8. 일괄 저장 (replaceAll + note, 추후 AI URL 파싱 연동용)
    const bulk = await api.call('POST', `/centers/${centerId}/discounts/bulk`, {
      cookie: owner.cookie,
      body: {
        replaceAll: true,
        note: 'AI 추출 안내 문구',
        items: [
          { targetGroup: '다둥이 행복카드', discountRate: '30%', requiredDocs: '다둥이카드', isInstantDiscount: true, details: '2자녀 이상' },
          { targetGroup: '경로우대', discountRate: '20%', requiredDocs: '신분증', isInstantDiscount: 'O', details: '만 65세 이상' },
        ],
      },
    });
    assert.equal(bulk.status, 201);
    assert.equal(bulk.body.count, 2);
    assert.equal(bulk.body.note, 'AI 추출 안내 문구');
  });
});
