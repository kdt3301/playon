import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createTestDb } from './helpers/testDb.js';
import { startServer } from './helpers/api.js';
import { koreaToday, toKoreaMinute } from '../src/programs/rules.js';

// 이미지 업로드·연결 통합 테스트 (로컬 MySQL playon_test_images)
const { db, skip } = await createTestDb('images');
let api, operator, admin, centerId;

const DAY = 86400000;
const dayFromNow = n => koreaToday(new Date(Date.now() + n * DAY));
const minuteFromNow = days => toKoreaMinute(new Date(Date.now() + days * DAY));

// 가장 작은 진짜 형식의 파일들 (앞부분 매직 넘버 + 임의 내용)
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('png-body')]);
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('jpg-body')]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBPVP8 ')]);

before(async () => {
  if (skip) return;
  api = await startServer(db);
  operator = await api.loginAs('CENTER_OPERATOR');
  admin = await api.loginAs('ADMIN');
  centerId = `ic-${randomUUID().slice(0, 8)}`;
  await db.query("INSERT INTO center (id, name, address, operating_hours) VALUES (?, '이미지센터', '주소', '06:00 ~ 23:00')", [centerId]);
  await db.query("INSERT INTO center_sport VALUES (?, '수영')", [centerId]);
  await db.query('INSERT INTO center_operator (id, user_id, center_id, granted_by) VALUES (?, ?, ?, ?)', [randomUUID(), operator.id, centerId, operator.id]);
});
after(async () => { if (skip) return; await api.close(); await db.end(); });

describe('업로드·보기', { skip }, () => {
  test('PNG·JPG·WebP 업로드 → DB에 저장 → 같은 바이트로 내려받기', async () => {
    for (const [buffer, type, name] of [[PNG, 'image/png', '수영장.png'], [JPG, 'image/jpeg', 'pool.JPG'], [WEBP, 'image/webp', 'a.webp']]) {
      const res = await api.upload(buffer, { type, name, cookie: operator.cookie });
      assert.equal(res.status, 201, JSON.stringify(res.body));
      assert.equal(res.body.url, `/api/v1/images/${res.body.id}`);
      assert.deepEqual([res.body.name, res.body.mimeType, res.body.byteSize], [name, type, buffer.length]);
      const file = await api.download(res.body.url);
      assert.equal(file.status, 200);
      assert.equal(file.headers.get('content-type'), type);
      assert.equal(file.headers.get('cross-origin-resource-policy'), 'cross-origin', '프론트 <img> 에서 불러올 수 있음');
      assert.ok(file.bytes.equals(buffer), '올린 파일과 똑같음');
    }
    const [[row]] = await db.query("SELECT i.storage_key, d.image_id FROM image i JOIN image_data d ON d.image_id = i.id WHERE i.uploaded_by = ? LIMIT 1", [operator.id]);
    assert.match(row.storage_key, /^db\//);
  });

  test('거부: 비로그인 401, 다른 형식 400, 확장자 불일치 400, 내용이 이미지가 아님 400, 빈 파일 400, 5MB 초과 413', async () => {
    assert.equal((await api.upload(PNG)).status, 401);
    assert.equal((await api.upload(Buffer.from('GIF89a'), { type: 'image/gif', name: 'a.gif', cookie: operator.cookie })).status, 400);
    assert.equal((await api.upload(PNG, { type: 'image/png', name: 'a.jpg', cookie: operator.cookie })).status, 400);
    assert.equal((await api.upload(Buffer.from('<script>'), { type: 'image/png', name: 'a.png', cookie: operator.cookie })).status, 400);
    assert.equal((await api.upload(JPG, { type: 'image/png', name: 'a.png', cookie: operator.cookie })).status, 400, 'JPG 내용을 PNG라고 속임');
    assert.equal((await api.upload(Buffer.alloc(0), { cookie: operator.cookie })).status, 400);
    const big = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]);
    assert.equal((await api.upload(big, { cookie: operator.cookie })).status, 413);
    assert.equal((await api.download('/api/v1/images/없는이미지')).status, 404);
  });

  test('버그 수정: 잘못 인코딩된 대체 텍스트·파일명 헤더는 500 대신 무시하고 업로드', async () => {
    const res = await api.upload(PNG, { cookie: operator.cookie, rawHeaders: { 'X-Alt-Text': '%E0%A4%A', 'X-File-Name': '100%.png' } });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.deepEqual([res.body.alt, res.body.name], ['', '']);
  });
});

describe('연결', { skip }, () => {
  test('프로그램·시설: 등록 때 imageId 연결 → imageUrl, 수정으로 교체·제거, 남이 올린 이미지는 400', async () => {
    const mine = (await api.upload(PNG, { cookie: operator.cookie })).body;
    const program = await api.call('POST', '/programs', {
      cookie: operator.cookie,
      body: { centerId, name: '사진 수영', sport: '수영', description: '소개', fee: 1000, capacity: 3, startDate: dayFromNow(14), endDate: dayFromNow(60), weekdays: [1], startTime: '10:00', endTime: '11:00', applicationStart: minuteFromNow(-1), applicationEnd: minuteFromNow(10), imageId: mine.id },
    });
    assert.equal(program.status, 201, JSON.stringify(program.body));
    assert.equal(program.body.imageUrl, mine.url);

    const facility = await api.call('POST', '/facilities', {
      cookie: operator.cookie,
      body: { centerId, name: '사진 레인', type: '레인', description: '설명', rules: '안내', hourlyFee: 1000, weekdays: [1], openTime: '09:00', closeTime: '18:00', slotMinutes: 60, imageId: mine.id },
    });
    assert.equal(facility.body.imageUrl, mine.url);
    const second = (await api.upload(JPG, { type: 'image/jpeg', name: 'b.jpg', cookie: operator.cookie })).body;
    assert.equal((await api.call('PATCH', `/facilities/${facility.body.id}`, { cookie: operator.cookie, body: { imageId: second.id } })).body.imageUrl, second.url);
    assert.equal((await api.call('PATCH', `/facilities/${facility.body.id}`, { cookie: operator.cookie, body: { imageId: null } })).body.imageUrl, null);
    assert.equal((await api.call('PATCH', `/programs/${program.body.id}`, { cookie: operator.cookie, body: { name: '이름만 수정' } })).body.imageUrl, mine.url, '보내지 않으면 그대로');

    const others = (await api.upload(PNG, { cookie: admin.cookie })).body;
    const stolen = await api.call('PATCH', `/programs/${program.body.id}`, { cookie: operator.cookie, body: { imageId: others.id } });
    assert.equal(stolen.status, 400);
    assert.ok(stolen.body.error.fieldErrors.image);
  });

  test('업로드 취소: 연결 안 된 본인 이미지만 삭제(파일 내용까지), 연결된 이미지 409, 남의 이미지 404, 비로그인 401', async () => {
    const loose = (await api.upload(PNG, { cookie: operator.cookie })).body;
    assert.equal((await api.call('DELETE', `/images/${loose.id}`, { cookie: admin.cookie })).status, 404, '남이 올린 이미지');
    assert.equal((await api.call('DELETE', `/images/${loose.id}`)).status, 401);
    assert.equal((await api.call('DELETE', `/images/${loose.id}`, { cookie: operator.cookie })).status, 200);
    assert.equal((await api.download(loose.url)).status, 404);
    const [[{ n }]] = await db.query('SELECT COUNT(*) AS n FROM image_data WHERE image_id = ?', [loose.id]);
    assert.equal(Number(n), 0);

    const used = (await api.upload(PNG, { cookie: operator.cookie })).body;
    const facility = await api.call('POST', '/facilities', {
      cookie: operator.cookie,
      body: { centerId, name: '삭제 확인 시설', type: '레인', description: '설명', rules: '안내', hourlyFee: 1000, weekdays: [1], openTime: '09:00', closeTime: '18:00', slotMinutes: 60, imageId: used.id },
    });
    assert.equal(facility.status, 201, JSON.stringify(facility.body));
    const blocked = await api.call('DELETE', `/images/${used.id}`, { cookie: operator.cookie });
    assert.equal(blocked.status, 409);
    assert.equal(blocked.body.error.code, 'IMAGE_IN_USE');
    assert.equal((await api.download(used.url)).status, 200, '연결된 이미지는 그대로');
  });

  test('센터 등록 신청: 대표 이미지·지도 이미지 → 승인하면 센터로 이어짐', async () => {
    const member = await api.loginAs('USER');
    const photo = (await api.upload(PNG, { cookie: member.cookie })).body;
    const map = (await api.upload(PNG, { cookie: member.cookie, name: 'map.png' })).body;
    const app = await api.call('POST', '/center-applications', {
      cookie: member.cookie,
      body: { name: '사진센터', address: '경기도 안양시 동안구 1', latitude: 37.3942972, longitude: 126.9638472, sports: ['수영'], description: '소개', facilities: '수영장', operatingHours: '06:00 ~ 22:00', representative: '홍길동', contact: '010-1111-2222', imageId: photo.id, staticMapImageId: map.id },
    });
    assert.equal(app.status, 201, JSON.stringify(app.body));
    assert.deepEqual([app.body.imageUrl, app.body.staticMapImageUrl], [photo.url, map.url]);
    const approved = await api.call('POST', `/admin/center-applications/${app.body.id}/reviews`, { cookie: admin.cookie, body: { status: 'APPROVED' } });
    assert.equal(approved.status, 200, JSON.stringify(approved.body));
    const center = (await api.call('GET', `/centers/${approved.body.centerId}`)).body;
    assert.deepEqual([center.imageUrl, center.staticMapImageUrl], [photo.url, map.url]);
  });

  test('공지: 최대 5장, 순서·대체 텍스트 유지, 수정으로 교체, 목록에도 포함', async () => {
    const uploads = [];
    for (let i = 0; i < 6; i += 1) uploads.push((await api.upload(PNG, { cookie: admin.cookie, name: `n${i}.png` })).body);
    const tooMany = await api.call('POST', '/notices', { cookie: admin.cookie, body: { title: '사진', content: '본문', images: uploads.map(u => ({ id: u.id })) } });
    assert.equal(tooMany.status, 400);
    const created = await api.call('POST', '/notices', { cookie: admin.cookie, body: { title: '사진 공지', content: '본문', images: [{ id: uploads[2].id, alt: '세 번째' }, { id: uploads[0].id }] } });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.deepEqual(created.body.images.map(i => [i.id, i.alt]), [[uploads[2].id, '세 번째'], [uploads[0].id, 'n0.png']]);
    assert.equal(created.body.images[0].url, uploads[2].url);

    const updated = await api.call('PATCH', `/notices/${created.body.id}`, { cookie: admin.cookie, body: { images: [{ id: uploads[0].id }, { id: uploads[4].id }] } });
    assert.deepEqual(updated.body.images.map(i => i.id), [uploads[0].id, uploads[4].id]);
    const listed = (await api.call('GET', '/notices?search=사진 공지')).body.items[0];
    assert.equal(listed.images.length, 2);
    const dup = await api.call('PATCH', `/notices/${created.body.id}`, { cookie: admin.cookie, body: { images: [{ id: uploads[0].id }, { id: uploads[0].id }] } });
    assert.equal(dup.status, 400, '같은 이미지 두 번');
  });
});
