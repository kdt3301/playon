import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createTestDb } from './helpers/testDb.js';
import { startServer } from './helpers/api.js';

// 센터 API 통합 테스트 (로컬 MySQL playon_test_centers)
const { db, skip } = await createTestDb('centers');
let api;

before(async () => { if (!skip) api = await startServer(db); });
after(async () => { if (skip) return; await api.close(); await db.end(); });

// 공개 목록 테스트용 센터를 SQL로 직접 넣기
async function insertCenter(id, { name, region = '경기도 안양시', address = '주소', lat = null, lng = null, sports = ['헬스'], approval = 'APPROVED', operation = 'ACTIVE', deleted = false, business = 'OPEN' }) {
  await db.query(
    `INSERT INTO center (id, name, region, address, latitude, longitude, operating_hours, approval_status, operation_status,
                         suspended_at, deleted_at, business_status)
     VALUES (?, ?, ?, ?, ?, ?, '09:00 ~ 21:00', ?, ?, ?, ?, ?)`,
    [id, name, region, address, lat, lng, approval, operation, operation === 'SUSPENDED' ? new Date() : null, deleted ? new Date() : null, business],
  );
  for (const sport of sports) await db.query('INSERT INTO center_sport VALUES (?, ?)', [id, sport]);
}

let appSeq = 1;
const application = (overrides = {}) => {
  const seq = appSeq++;
  return {
    name: `테스트 스포츠센터 ${seq}`, representative: '홍길동', contact: '010-1234-5678', address: `경기도 안양시 만안구 테스트로 ${seq}`,
    detailAddress: `${seq}층`, description: '센터 소개', sports: ['헬스', '수영'], operatingHours: '평일 09:00 ~ 21:00 / 주말 10:00 ~ 18:00',
    weekdayHours: '09:00 ~ 21:00', weekendHours: '주말 휴무', holidays: '설·추석', facilities: '헬스장, 수영장', latitude: 37.40175, longitude: 126.922667,
    ...overrides,
  };
};

describe('센터 공개 목록·검색', { skip }, () => {
  before(async () => {
    await insertCenter('c-anyang', { name: '안양 스포츠센터', region: '경기도 안양시 만안구', address: '경기도 안양시 만안구 만안로 244', lat: 37.40175, lng: 126.922667, sports: ['헬스', '수영'] });
    await insertCenter('c-beomgye', { name: '범계 요가스튜디오', region: '경기도 안양시 동안구 범계', address: '경기도 안양시 동안구 동안로 지하130', lat: 37.38965, lng: 126.9506139, sports: ['요가'] });
    await insertCenter('c-suwon', { name: '수원 종합스포츠센터', region: '경기도 수원시 팔달구', address: '경기도 수원시 팔달구 덕영대로 924', lat: 37.26583, lng: 126.99972, sports: ['수영'] });
    await insertCenter('c-nocoord', { name: '좌표없는 헬스장', region: '경기도 안양시', address: '경기도 안양시 어딘가 1', sports: ['헬스'] });
    await insertCenter('c-sanbon', { name: '산본 배드민턴센터', region: '경기도 군포시', address: '경기도 군포시 번영로 504', lat: 37.35806, lng: 126.93306, sports: ['배드민턴'], business: 'TEMPORARILY_CLOSED' });
    await insertCenter('c-pending', { name: '승인대기 센터', approval: 'PENDING' });
    await insertCenter('c-suspended', { name: '중지된 센터', operation: 'SUSPENDED' });
    await insertCenter('c-deleted', { name: '삭제된 센터', deleted: true });
  });

  test('공개 센터만: 승인 대기·운영 중지·삭제 센터는 제외', async () => {
    const res = await api.call('GET', '/centers');
    assert.equal(res.status, 200);
    const ids = res.body.items.map(c => c.id).sort();
    assert.deepEqual(ids, ['c-anyang', 'c-beomgye', 'c-nocoord', 'c-sanbon', 'c-suwon']);
    assert.equal(res.body.total, 5);
    const sanbon = res.body.items.find(c => c.id === 'c-sanbon');
    assert.equal(sanbon.status, '임시 휴관');
    assert.deepEqual(res.body.items.find(c => c.id === 'c-anyang').sports, ['수영', '헬스']);
  });

  test('검색: 띄어쓰기로 나눈 단어가 모두 이름·지역·주소·운동 종목에 부분 일치', async () => {
    const res = await api.call('GET', `/centers?search=${encodeURIComponent('안양 요가')}`);
    assert.deepEqual(res.body.items.map(c => c.id), ['c-beomgye']);
    const byAddress = await api.call('GET', `/centers?search=${encodeURIComponent('만안로')}`);
    assert.deepEqual(byAddress.body.items.map(c => c.id), ['c-anyang']);
    const bySport = await api.call('GET', `/centers?search=${encodeURIComponent('수영')}`);
    assert.deepEqual(bySport.body.items.map(c => c.id).sort(), ['c-anyang', 'c-suwon']);
    assert.equal((await api.call('GET', `/centers?search=${encodeURIComponent('100%')}`)).body.total, 0, 'LIKE 특수문자도 안전');
  });

  test('종목 필터', async () => {
    const res = await api.call('GET', `/centers?sport=${encodeURIComponent('수영')}`);
    assert.deepEqual(res.body.items.map(c => c.id).sort(), ['c-anyang', 'c-suwon']);
  });

  test('거리 검색: 기본 반경 3km(1·3·5·10·20km 동적 필터), 좌표 없는 센터 제외', async () => {
    // 기본값 3km: 안양(0km), 범계(~2.8km)만 포함, 산본(~4.9km)·수원(~16.6km) 제외
    const res = await api.call('GET', '/centers?latitude=37.40175&longitude=126.922667');
    assert.deepEqual(res.body.items.map(c => c.id), ['c-anyang', 'c-beomgye']);
    assert.equal(res.body.items[0].distanceKm, 0);
    assert.ok(res.body.items[1].distanceKm > 2 && res.body.items[1].distanceKm < 3);

    // 1km: 안양만 포함
    const r1 = await api.call('GET', '/centers?latitude=37.40175&longitude=126.922667&radiusKm=1');
    assert.deepEqual(r1.body.items.map(c => c.id), ['c-anyang']);

    // 5km / 10km: 산본 포함
    const r5 = await api.call('GET', '/centers?latitude=37.40175&longitude=126.922667&radiusKm=5');
    assert.deepEqual(r5.body.items.map(c => c.id), ['c-anyang', 'c-beomgye', 'c-sanbon']);
    const r10 = await api.call('GET', '/centers?latitude=37.40175&longitude=126.922667&radiusKm=10');
    assert.deepEqual(r10.body.items.map(c => c.id), ['c-anyang', 'c-beomgye', 'c-sanbon']);

    const wide = await api.call('GET', '/centers?latitude=37.40175&longitude=126.922667&radiusKm=20');
    assert.ok(wide.body.items.some(c => c.id === 'c-suwon'), '20km면 수원 포함');
    assert.equal((await api.call('GET', '/centers?latitude=999&longitude=126.9')).status, 400);
  });

  test('거리 + 검색어 AND 조건: 반경 10km 이내이면서 검색어 일치하는 센터만 반환 (10km 밖 일치 센터 제외)', async () => {
    // '스포츠센터'는 c-anyang(0km)과 c-suwon(10km 밖) 모두 이름에 포함되지만 10km 이내인 c-anyang만 반환
    const res = await api.call('GET', `/centers?latitude=37.40175&longitude=126.922667&radiusKm=10&search=${encodeURIComponent('스포츠센터')}`);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.items.map(c => c.id), ['c-anyang']);
    // '수원'은 10km 밖에만 있으므로 반경 10km 조건과 AND 결합 시 0건
    const outsideOnly = await api.call('GET', `/centers?latitude=37.40175&longitude=126.922667&radiusKm=10&search=${encodeURIComponent('수원')}`);
    assert.equal(outsideOnly.status, 200);
    assert.equal(outsideOnly.body.total, 0);
    assert.deepEqual(outsideOnly.body.items, []);
    // 종목 검색어('수영')도 10km 이내인 c-anyang만 포함 (c-suwon 제외)
    const sportAndRadius = await api.call('GET', `/centers?latitude=37.40175&longitude=126.922667&radiusKm=10&search=${encodeURIComponent('수영')}`);
    assert.deepEqual(sportAndRadius.body.items.map(c => c.id), ['c-anyang']);
  });

  test('페이지 나누기', async () => {
    const res = await api.call('GET', '/centers?size=2&page=2');
    assert.equal(res.body.items.length, 2);
    assert.equal(res.body.total, 5);
  });

  test('상세: 공개 센터만, 운영 중지 센터는 404', async () => {
    assert.equal((await api.call('GET', '/centers/c-anyang')).body.name, '안양 스포츠센터');
    assert.equal((await api.call('GET', '/centers/c-suspended')).status, 404);
    assert.equal((await api.call('GET', '/centers/none')).status, 404);
  });
});

describe('센터 등록 신청', { skip }, () => {
  test('로그인 필요, 관리자는 신청 불가', async () => {
    assert.equal((await api.call('POST', '/center-applications', { body: application() })).status, 401);
    const admin = await api.loginAs('ADMIN');
    assert.equal((await api.call('POST', '/center-applications', { body: application(), cookie: admin.cookie })).status, 403);
  });

  test('입력 검증: 종목·운영시간·연락처·필수 항목', async () => {
    const user = await api.loginAs('USER');
    const res = await api.call('POST', '/center-applications', { cookie: user.cookie, body: application({ sports: ['스쿼시'], operatingHours: '아침부터 저녁', contact: '12345', facilities: '' }) });
    assert.equal(res.status, 400);
    for (const field of ['sports', 'operatingHours', 'contact', 'facilities']) assert.ok(res.body.error.fieldErrors[field], field);
  });

  test('좌표 누락·비정상 좌표 차단: address, latitude, longitude가 모두 유효해야 신청 가능', async () => {
    const user = await api.loginAs('USER');
    const missingLng = await api.call('POST', '/center-applications', { cookie: user.cookie, body: application({ name: '좌표누락센터', longitude: undefined }) });
    assert.equal(missingLng.status, 400);
    assert.ok(missingLng.body.error.fieldErrors.longitude);

    const missingBoth = await api.call('POST', '/center-applications', { cookie: user.cookie, body: application({ name: '좌표없음센터', latitude: null, longitude: null }) });
    assert.equal(missingBoth.status, 400);
    assert.ok(missingBoth.body.error.fieldErrors.latitude);
    assert.ok(missingBoth.body.error.fieldErrors.longitude);

    const outOfRange = await api.call('POST', '/center-applications', { cookie: user.cookie, body: application({ name: '범위초과센터', latitude: 95, longitude: '126.9' }) });
    assert.equal(outOfRange.status, 400);
    assert.ok(outOfRange.body.error.fieldErrors.latitude);
    assert.ok(outOfRange.body.error.fieldErrors.longitude);

    const zeroZero = await api.call('POST', '/center-applications', { cookie: user.cookie, body: application({ name: '영좌표센터', latitude: 0, longitude: 0 }) });
    assert.equal(zeroZero.status, 400);
    assert.ok(zeroZero.body.error.fieldErrors.latitude);
    assert.ok(zeroZero.body.error.fieldErrors.longitude);
  });

  test('신청 성공: PENDING, 지역은 주소 앞 3단어, 유효한 좌표 저장, 이미지 미첨부 시 NULL 허용', async () => {
    const user = await api.loginAs('USER');
    const admin = await api.loginAs('ADMIN');
    const res = await api.call('POST', '/center-applications', {
      cookie: user.cookie,
      body: application({
        name: '지도확인센터',
        address: '경기도 안양시 만안구 만안로 244',
        detailAddress: '2층',
        websiteUrl: 'www.anyang-playon.or.kr',
        imageId: null,
        staticMapImageId: null,
      }),
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.approvalStatus, 'PENDING');
    assert.equal(res.body.region, '경기도 안양시 만안구');
    assert.equal(res.body.websiteUrl, 'https://www.anyang-playon.or.kr');
    assert.equal(res.body.latitude, 37.40175);
    assert.equal(res.body.longitude, 126.922667);
    assert.equal(res.body.imageUrl, null);
    assert.equal(res.body.staticMapImageUrl, null);
    assert.deepEqual(res.body.sports, ['헬스', '수영']);
    assert.equal(res.body.ownerId, user.id);

    // 사진 없이 신청한 센터도 승인 시 정상 공개되며 좌표·주소·연락처·종목·소개·주요 시설·공개 대관 시설이 모두 반환되고 이미지 컬럼은 NULL 유지
    const approved = await api.call('POST', `/admin/center-applications/${res.body.id}/reviews`, { cookie: admin.cookie, body: { status: 'APPROVED' } });
    assert.equal(approved.status, 200);
    const createdCenterId = approved.body.centerId;

    // 공개 시설 1건 + 비공개 시설 1건 등록 → 상세 응답 publicFacilities에는 공개 시설만 포함되어야 함
    const pubFacId = `fac-pub-${randomUUID().slice(0, 8)}`;
    const privFacId = `fac-priv-${randomUUID().slice(0, 8)}`;
    await db.query(
      `INSERT INTO facility (id, center_id, name, type, description, rules, location, max_capacity, open_time, close_time, slot_minutes, hourly_fee, visibility, created_by, updated_by)
       VALUES (?, ?, '실내 수영장 1레인', '수영장', '25m 레인', '수모 착용', '지하 1층', 20, '09:00', '21:00', 60, 25000, 'PUBLIC', ?, ?),
              (?, ?, '비공개 창고', '기타', '비공개', '출입금지', '지하 2층', 5, '09:00', '18:00', 60, 10000, 'PRIVATE', ?, ?)`,
      [pubFacId, createdCenterId, user.id, user.id, privFacId, createdCenterId, user.id, user.id],
    );
    await db.query('INSERT INTO facility_weekday (facility_id, weekday) VALUES (?, 1), (?, 3), (?, 5)', [pubFacId, pubFacId, pubFacId]);

    const detail = await api.call('GET', `/centers/${createdCenterId}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.latitude, 37.40175);
    assert.equal(detail.body.longitude, 126.922667);
    assert.equal(detail.body.address, '경기도 안양시 만안구 만안로 244');
    assert.equal(detail.body.detailAddress, '2층');
    assert.equal(detail.body.contact, '010-1234-5678');
    assert.deepEqual(detail.body.sports, ['수영', '헬스']);
    assert.equal(detail.body.weekdayHours, '09:00 ~ 21:00');
    assert.equal(detail.body.weekendHours, '주말 휴무');
    assert.equal(detail.body.holidays, '설·추석');
    assert.equal(detail.body.description, '센터 소개');
    assert.equal(detail.body.facilities, '헬스장, 수영장');
    assert.equal(detail.body.websiteUrl, 'https://www.anyang-playon.or.kr');
    assert.equal(detail.body.imageUrl, null);
    assert.equal(detail.body.staticMapImageUrl, null);
    assert.equal(detail.body.publicFacilities.length, 1);
    assert.equal(detail.body.publicFacilities[0].id, pubFacId);
    assert.equal(detail.body.publicFacilities[0].name, '실내 수영장 1레인');
    assert.equal(detail.body.publicFacilities[0].hourlyFee, 25000);
    assert.deepEqual(detail.body.publicFacilities[0].weekdays, [1, 3, 5]);
  });

  test('중복 신청 409, 반려된 뒤에는 다시 신청 가능', async () => {
    const user = await api.loginAs('USER');
    const admin = await api.loginAs('ADMIN');
    const dupAddr = '경기도 안양시 만안구 중복확인로 10';
    const first = await api.call('POST', '/center-applications', { cookie: user.cookie, body: application({ name: '중복센터', address: dupAddr, detailAddress: '1층' }) });
    assert.equal(first.status, 201);
    const dupRes = await api.call('POST', '/center-applications', { cookie: user.cookie, body: application({ name: '중복센터', address: dupAddr, detailAddress: '1층' }) });
    assert.equal(dupRes.status, 409);
    assert.equal(dupRes.body.error.message, '이미 동일한 주소와 센터명(또는 상세주소)으로 등록된 센터가 있습니다.');
    await api.call('POST', `/admin/center-applications/${first.body.id}/reviews`, { cookie: admin.cookie, body: { status: 'REJECTED', reason: '서류 미비' } });
    assert.equal((await api.call('POST', '/center-applications', { cookie: user.cookie, body: application({ name: '중복센터', address: dupAddr, detailAddress: '1층' }) })).status, 201);
  });

  test('도로명 주소 + 센터명/상세주소 중복 차단(공백 정규화), 같은 부지 별도 시설 허용, 홈페이지 URL 검증 및 운영자 수정(자기 자신 제외)', async () => {
    const owner = await api.loginAs('USER');
    const other = await api.loginAs('USER');
    const admin = await api.loginAs('ADMIN');
    const siteAddr = '서울특별시 영등포구 국회대로 777';

    // 1. 잘못된 URL 형식은 400 차단
    const badUrl = await api.call('POST', '/center-applications', {
      cookie: owner.cookie,
      body: application({ name: 'URL검증센터', address: siteAddr, detailAddress: 'A동', websiteUrl: 'javascript:alert(1)' }),
    });
    assert.equal(badUrl.status, 400);
    assert.ok(badUrl.body.error.fieldErrors.websiteUrl);

    // 2. 첫 번째 센터 등록·승인 (수영장, A동, 스킴 생략 URL 자동 https:// 정규화)
    const app1 = await api.call('POST', '/center-applications', {
      cookie: owner.cookie,
      body: application({ name: '국회 체육관 수영장', address: siteAddr, detailAddress: 'A동', websiteUrl: 'www.ydp-pool.or.kr' }),
    });
    assert.equal(app1.status, 201);
    assert.equal(app1.body.websiteUrl, 'https://www.ydp-pool.or.kr');
    const approved1 = await api.call('POST', `/admin/center-applications/${app1.body.id}/reviews`, { cookie: admin.cookie, body: { status: 'APPROVED' } });
    assert.equal(approved1.status, 200);
    const center1Id = approved1.body.centerId;

    // 3. 공백이 다른 동일 주소 + 동일 센터명 → 409 차단
    const dupName = await api.call('POST', '/center-applications', {
      cookie: other.cookie,
      body: application({ name: '  국회   체육관   수영장 ', address: '서울특별시  영등포구   국회대로 777 ', detailAddress: 'B동' }),
    });
    assert.equal(dupName.status, 409);
    assert.equal(dupName.body.error.message, '이미 동일한 주소와 센터명(또는 상세주소)으로 등록된 센터가 있습니다.');

    // 4. 동일 주소 + 다른 센터명 + 동일 상세주소(공백 변형) → 409 차단
    const dupDetail = await api.call('POST', '/center-applications', {
      cookie: other.cookie,
      body: application({ name: '국회 체육관 헬스장', address: siteAddr, detailAddress: '  A동  ' }),
    });
    assert.equal(dupDetail.status, 409);

    // 5. 동일 부지(같은 도로명 주소) + 다른 센터명 + 다른 상세주소(B동) → 허용!
    const app2 = await api.call('POST', '/center-applications', {
      cookie: owner.cookie,
      body: application({ name: '국회 다목적체육관', address: siteAddr, detailAddress: 'B동', websiteUrl: 'https://www.ydp-gym.or.kr' }),
    });
    assert.equal(app2.status, 201);
    const approved2 = await api.call('POST', `/admin/center-applications/${app2.body.id}/reviews`, { cookie: admin.cookie, body: { status: 'APPROVED' } });
    assert.equal(approved2.status, 200);
    const center2Id = approved2.body.centerId;

    // 6. 운영자 센터 정보 수정: 자기 자신 수정(홈페이지 URL 변경)은 중복 오탐 없이 200 성공
    const selfUpdate = await api.call('PATCH', `/centers/${center1Id}`, {
      cookie: owner.cookie,
      body: { name: '국회 체육관 수영장', detailAddress: 'A동', websiteUrl: 'ydp-pool.go.kr/discount' },
    });
    assert.equal(selfUpdate.status, 200);
    assert.equal(selfUpdate.body.websiteUrl, 'https://ydp-pool.go.kr/discount');

    // 운영자 센터 목록에서도 websiteUrl이 반환됨
    const opCenters = await api.call('GET', '/operator/centers', { cookie: owner.cookie });
    assert.equal(opCenters.status, 200);
    assert.equal(opCenters.body.items.find(c => c.id === center1Id)?.websiteUrl, 'https://ydp-pool.go.kr/discount');

    // 7. 수정 시 다른 센터(center1)와 주소+상세주소가 겹치도록 변경하면 409 차단
    const collideUpdate = await api.call('PATCH', `/centers/${center2Id}`, {
      cookie: owner.cookie,
      body: { detailAddress: 'A동' },
    });
    assert.equal(collideUpdate.status, 409);
    assert.equal(collideUpdate.body.error.message, '이미 동일한 주소와 센터명(또는 상세주소)으로 등록된 센터가 있습니다.');

    // 8. 다른 운영자(비소유)가 수정 시도 시 403 차단
    const outsider = await api.loginAs('CENTER_OPERATOR');
    const forbiddenUpdate = await api.call('PATCH', `/centers/${center1Id}`, {
      cookie: outsider.cookie,
      body: { websiteUrl: 'https://other.example.com' },
    });
    assert.equal(forbiddenUpdate.status, 403);
  });

  test('내 신청 목록에는 내 것만', async () => {
    const a = await api.loginAs('USER');
    const b = await api.loginAs('USER');
    await api.call('POST', '/center-applications', { cookie: a.cookie, body: application({ name: 'A의 센터' }) });
    await api.call('POST', '/center-applications', { cookie: b.cookie, body: application({ name: 'B의 센터' }) });
    const mine = await api.call('GET', '/me/center-applications', { cookie: a.cookie });
    assert.deepEqual(mine.body.items.map(x => x.name), ['A의 센터']);
  });
});

describe('관리자 심사·운영 조치', { skip }, () => {
  let admin;
  before(async () => { admin = await api.loginAs('ADMIN'); });

  test('관리자 전용: 일반 회원은 403', async () => {
    const user = await api.loginAs('USER');
    assert.equal((await api.call('GET', '/admin/center-applications', { cookie: user.cookie })).status, 403);
    assert.equal((await api.call('GET', '/admin/centers', { cookie: user.cookie })).status, 403);
  });

  test('보류·반려는 사유 필수, 반려 사유는 신청자에게 표시', async () => {
    const user = await api.loginAs('USER');
    const app = await api.call('POST', '/center-applications', { cookie: user.cookie, body: application({ name: '반려될 센터' }) });
    const noReason = await api.call('POST', `/admin/center-applications/${app.body.id}/reviews`, { cookie: admin.cookie, body: { status: 'HELD' } });
    assert.equal(noReason.status, 400);
    assert.equal((await api.call('POST', `/admin/center-applications/${app.body.id}/reviews`, { cookie: admin.cookie, body: { status: 'HELD', reason: '주소 확인 중' } })).body.approvalStatus, 'HELD');
    const rejected = await api.call('POST', `/admin/center-applications/${app.body.id}/reviews`, { cookie: admin.cookie, body: { status: 'REJECTED', reason: '사업자 확인 불가' } });
    assert.equal(rejected.body.approvalStatus, 'REJECTED');
    const mine = await api.call('GET', '/me/center-applications', { cookie: user.cookie });
    assert.equal(mine.body.items[0].rejectionReason, '사업자 확인 불가');
    const [audits] = await db.query("SELECT action FROM approval_audit WHERE kind = 'CENTER_APPLICATION' AND target_id = ? ORDER BY occurred_at", [app.body.id]);
    assert.deepEqual(audits.map(a => a.action), ['HELD', 'REJECTED']);
  });

  test('승인: 센터 생성·종목·운영자 연결·역할 승격·감사 로그가 함께 저장되고 공개 목록에 나타남', async () => {
    const user = await api.loginAs('USER');
    const app = await api.call('POST', '/center-applications', { cookie: user.cookie, body: application({ name: '승인될 스포츠센터' }) });
    const res = await api.call('POST', `/admin/center-applications/${app.body.id}/reviews`, { cookie: admin.cookie, body: { status: 'APPROVED', version: app.body.version } });
    assert.equal(res.status, 200);
    assert.equal(res.body.approvalStatus, 'APPROVED');
    const centerId = res.body.centerId;
    assert.ok(centerId);

    const detail = await api.call('GET', `/centers/${centerId}`);
    assert.equal(detail.body.name, '승인될 스포츠센터');
    assert.deepEqual(detail.body.sports.sort(), ['수영', '헬스']);
    const [[link]] = await db.query('SELECT membership_status, granted_by FROM center_operator WHERE user_id = ? AND center_id = ?', [user.id, centerId]);
    assert.deepEqual({ ...link }, { membership_status: 'ACTIVE', granted_by: admin.id });
    assert.equal((await api.call('GET', '/auth/me', { cookie: user.cookie })).body.user.role, 'CENTER_OPERATOR', '기존 세션에서도 바로 운영자');
    const [audits] = await db.query('SELECT action FROM approval_audit WHERE target_id IN (?, ?) ORDER BY action', [app.body.id, user.id]);
    assert.deepEqual(audits.map(a => a.action), ['APPROVED', 'ROLE_GRANTED']);

    assert.equal((await api.call('POST', `/admin/center-applications/${app.body.id}/reviews`, { cookie: admin.cookie, body: { status: 'REJECTED', reason: 'x' } })).status, 409, '이미 처리된 신청');
  });

  test('운영자가 추가 센터를 승인받으면 역할은 그대로, 센터만 추가 연결', async () => {
    const operator = await api.loginAs('CENTER_OPERATOR');
    const app = await api.call('POST', '/center-applications', { cookie: operator.cookie, body: application({ name: '두번째 센터' }) });
    await api.call('POST', `/admin/center-applications/${app.body.id}/reviews`, { cookie: admin.cookie, body: { status: 'APPROVED' } });
    const [[{ n }]] = await db.query("SELECT COUNT(*) AS n FROM approval_audit WHERE action = 'ROLE_GRANTED' AND target_id = ?", [operator.id]);
    assert.equal(n, 0);
  });

  test('오래된 버전으로 처리하면 409 STALE_VERSION', async () => {
    const user = await api.loginAs('USER');
    const app = await api.call('POST', '/center-applications', { cookie: user.cookie, body: application({ name: '버전센터' }) });
    await api.call('POST', `/admin/center-applications/${app.body.id}/reviews`, { cookie: admin.cookie, body: { status: 'HELD', reason: '확인 중' } });
    const stale = await api.call('POST', `/admin/center-applications/${app.body.id}/reviews`, { cookie: admin.cookie, body: { status: 'APPROVED', version: app.body.version } });
    assert.equal(stale.status, 409);
    assert.equal(stale.body.error.code, 'STALE_VERSION');
  });

  test('동시에 두 번 승인해도 센터는 하나만 생성 (행 잠금)', async () => {
    const user = await api.loginAs('USER');
    const app = await api.call('POST', '/center-applications', { cookie: user.cookie, body: application({ name: '동시승인센터' }) });
    const results = await Promise.all([1, 2].map(() => api.call('POST', `/admin/center-applications/${app.body.id}/reviews`, { cookie: admin.cookie, body: { status: 'APPROVED' } })));
    assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
    const [[{ n }]] = await db.query("SELECT COUNT(*) AS n FROM center WHERE name = '동시승인센터'");
    assert.equal(n, 1);
  });

  test('운영 중지: 사유 필수, 공개에서 제외, 신청자 내역은 SUSPENDED, 재개하면 다시 공개', async () => {
    const user = await api.loginAs('USER');
    const app = await api.call('POST', '/center-applications', { cookie: user.cookie, body: application({ name: '중지될 센터' }) });
    const approved = await api.call('POST', `/admin/center-applications/${app.body.id}/reviews`, { cookie: admin.cookie, body: { status: 'APPROVED' } });
    const centerId = approved.body.centerId;

    assert.equal((await api.call('PATCH', `/admin/centers/${centerId}/operation`, { cookie: admin.cookie, body: { suspended: true } })).status, 400);
    const suspended = await api.call('PATCH', `/admin/centers/${centerId}/operation`, { cookie: admin.cookie, body: { suspended: true, reason: '민원 확인' } });
    assert.equal(suspended.body.operationStatus, 'SUSPENDED');
    assert.equal(suspended.body.suspendedReason, '민원 확인');
    assert.equal((await api.call('GET', `/centers/${centerId}`)).status, 404);
    assert.equal((await api.call('GET', '/me/center-applications', { cookie: user.cookie })).body.items[0].approvalStatus, 'SUSPENDED');
    assert.equal((await api.call('PATCH', `/admin/centers/${centerId}/operation`, { cookie: admin.cookie, body: { suspended: true, reason: '또' } })).status, 409);

    const resumed = await api.call('PATCH', `/admin/centers/${centerId}/operation`, { cookie: admin.cookie, body: { suspended: false, reason: '확인 완료' } });
    assert.equal(resumed.body.operationStatus, 'ACTIVE');
    assert.equal((await api.call('GET', `/centers/${centerId}`)).status, 200);
    const managed = await api.call('GET', '/admin/centers', { cookie: admin.cookie });
    assert.ok(managed.body.items.some(c => c.id === centerId));
    const [audits] = await db.query("SELECT action FROM approval_audit WHERE kind = 'CENTER' AND target_id = ? ORDER BY occurred_at", [centerId]);
    assert.deepEqual(audits.map(a => a.action), ['CENTER_SUSPENDED', 'CENTER_RESUMED']);
  });
});

describe('회원별 이용 센터 등록 및 registeredOnly 필터', { skip }, () => {
  test('다중 등록·중복 멱등·해제 및 권한/존재 검증', async () => {
    assert.equal((await api.call('GET', '/me/registered-centers')).status, 401);
    const admin = await api.loginAs('ADMIN');
    assert.equal((await api.call('POST', '/me/registered-centers', { cookie: admin.cookie, body: { centerId: 'c-anyang' } })).status, 403);

    const user = await api.loginAs('USER');
    assert.deepEqual((await api.call('GET', '/me/registered-centers', { cookie: user.cookie })).body.items, []);
    assert.equal((await api.call('POST', '/me/registered-centers', { cookie: user.cookie, body: { centerId: '' } })).status, 400);
    assert.equal((await api.call('POST', '/me/registered-centers', { cookie: user.cookie, body: { centerId: 'c-suspended' } })).status, 404);

    // 10km 안(c-anyang) + 10km 밖(c-suwon) 다중 등록
    const first = await api.call('POST', '/me/registered-centers', { cookie: user.cookie, body: { centerId: 'c-anyang' } });
    assert.equal(first.status, 201);
    assert.equal(first.body.id, 'c-anyang');
    assert.ok(first.body.registeredAt);

    // 중복 등록 시 200 멱등
    const dup = await api.call('POST', '/me/registered-centers', { cookie: user.cookie, body: { centerId: 'c-anyang' } });
    assert.equal(dup.status, 200);

    const second = await api.call('POST', '/me/registered-centers', { cookie: user.cookie, body: { centerId: 'c-suwon' } });
    assert.equal(second.status, 201);

    const list = await api.call('GET', '/me/registered-centers', { cookie: user.cookie });
    assert.equal(list.status, 200);
    assert.equal(list.body.total, 2);
    assert.deepEqual(list.body.items.map(c => c.id).sort(), ['c-anyang', 'c-suwon']);

    // 등록 해제
    const removed = await api.call('DELETE', '/me/registered-centers/c-anyang', { cookie: user.cookie });
    assert.equal(removed.status, 200);
    const afterRemove = await api.call('GET', '/me/registered-centers', { cookie: user.cookie });
    assert.deepEqual(afterRemove.body.items.map(c => c.id), ['c-suwon']);
  });

  test('registeredOnly=true: 등록한 센터의 프로그램·인기 프로그램·시설만 노출 (비로그인 0건)', async () => {
    const admin = await api.loginAs('ADMIN');
    const user = await api.loginAs('USER');
    // 공개 프로그램·시설을 c-anyang과 c-suwon에 1개씩 삽입
    await db.query(
      `INSERT INTO program (id, center_id, name, sport, description, fee, start_date, end_date, start_time, end_time, capacity,
                            application_start, application_end, application_type, visibility, recruitment_control, created_by, updated_by)
       VALUES
         ('p-anyang', 'c-anyang', '안양 수영반', '수영', '설명', 50000, '2027-01-04', '2027-02-26', '07:00', '08:00', 10, '2026-11-01 00:00:00', '2027-01-01 00:00:00', 'DIRECT', 'PUBLIC', 'ACTIVE', ?, ?),
         ('p-suwon',  'c-suwon',  '수원 수영반', '수영', '설명', 50000, '2027-01-04', '2027-02-26', '07:00', '08:00', 10, '2026-11-01 00:00:00', '2027-01-01 00:00:00', 'DIRECT', 'PUBLIC', 'ACTIVE', ?, ?)`,
      [admin.id, admin.id, admin.id, admin.id],
    );
    await db.query("INSERT INTO program_weekday VALUES ('p-anyang', 1), ('p-suwon', 1)");
    await db.query(
      `INSERT INTO facility (id, center_id, name, type, description, rules, location, open_time, close_time, slot_minutes, hourly_fee,
                             visibility, booking_control, created_by, updated_by)
       VALUES
         ('f-anyang', 'c-anyang', '안양 코트', '코트', '설명', '규칙', '1층', '09:00', '21:00', 60, 10000, 'PUBLIC', 'ACTIVE', ?, ?),
         ('f-suwon',  'c-suwon',  '수원 코트', '코트', '설명', '규칙', '1층', '09:00', '21:00', 60, 10000, 'PUBLIC', 'ACTIVE', ?, ?)`,
      [admin.id, admin.id, admin.id, admin.id],
    );
    await db.query("INSERT INTO facility_weekday VALUES ('f-anyang', 1), ('f-suwon', 1)");

    // 비로그인: registeredOnly=true → 모두 빈 배열
    assert.deepEqual((await api.call('GET', '/programs?registeredOnly=true')).body.items, []);
    assert.deepEqual((await api.call('GET', '/programs/popular?registeredOnly=true')).body.items, []);
    assert.deepEqual((await api.call('GET', '/facilities?registeredOnly=true')).body.items, []);

    // 로그인했지만 등록 센터 0건 → 모두 빈 배열
    assert.deepEqual((await api.call('GET', '/programs?registeredOnly=true', { cookie: user.cookie })).body.items, []);
    assert.deepEqual((await api.call('GET', '/programs/popular?registeredOnly=true', { cookie: user.cookie })).body.items, []);
    assert.deepEqual((await api.call('GET', '/facilities?registeredOnly=true', { cookie: user.cookie })).body.items, []);

    // c-anyang만 등록 → p-anyang, f-anyang만 반환 (c-suwon 제외)
    await api.call('POST', '/me/registered-centers', { cookie: user.cookie, body: { centerId: 'c-anyang' } });
    const progs = await api.call('GET', '/programs?registeredOnly=true', { cookie: user.cookie });
    assert.deepEqual(progs.body.items.map(p => p.id), ['p-anyang']);
    const pop = await api.call('GET', '/programs/popular?registeredOnly=true', { cookie: user.cookie });
    assert.deepEqual(pop.body.items.map(p => p.id), ['p-anyang']);
    const facs = await api.call('GET', '/facilities?registeredOnly=true', { cookie: user.cookie });
    assert.deepEqual(facs.body.items.map(f => f.id), ['f-anyang']);
  });
});
