import { attachImage } from './images.js';
import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { withTransaction } from '../db.js';
import { errors, HttpError } from '../errors.js';
import { GUEST_CENTER_PREVIEW_RESPONSE, requireRole } from '../auth/middleware.js';
import { pageParams, writeAudit } from '../audit.js';
import { toApplicationDto, toCenterDto, toCenterFacilitySummaryDto, toManagedCenterDto } from '../centers/dto.js';
import {
  normalizeWhitespace,
  requireReason,
  validateCenterApplication,
  validateCenterUpdate,
} from '../centers/validation.js';
import { likeTerm, toIso } from '../sql.js';

// 센터 (API-16 ~ 23)
//   공개    GET   /centers                                 목록·검색 (이름·지역, 종목, 기본 3km 거리)
//           GET   /centers/:id                             상세
//   회원    POST  /center-applications                     센터 등록 신청 (USER, CENTER_OPERATOR)
//           GET   /me/center-applications                  내 신청 목록
//   운영자  PATCH /centers/:id                             내 센터 정보 수정 (중복 차단·홈페이지 URL 포함)
//   관리자  GET   /admin/center-applications               신청 목록 (?status=)
//           POST  /admin/center-applications/:id/reviews   승인 / 반려 / 보류
//           GET   /admin/centers                           전체 센터 (운영 중지 포함)
//           PATCH /admin/centers/:id/operation             운영 중지 / 재개

const DUPLICATE_CENTER_MESSAGE = '이미 동일한 주소와 센터명(또는 상세주소)으로 등록된 센터가 있습니다.';

// 센터 + 종목 목록을 한 번에 (종목은 쉼표로 이어 붙여 받음)
const CENTER_SELECT = `
  SELECT c.*,
         (SELECT GROUP_CONCAT(cs.sport ORDER BY cs.sport SEPARATOR ',')
            FROM center_sport cs WHERE cs.center_id = c.id) AS sports`;
// 일반 사용자에게 보이는 센터: 승인됨 + 운영 중지 아님 + 삭제 안 됨
const PUBLIC_WHERE = `c.approval_status = 'APPROVED' AND c.operation_status = 'ACTIVE' AND c.deleted_at IS NULL`;

const APPLICATION_SELECT = `
  SELECT a.*, c.operation_status AS center_operation_status, c.deleted_at AS center_deleted_at
    FROM center_application a
    LEFT JOIN center c ON c.id = a.approved_center_id`;


function parseNumber(value) {
  if (value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : NaN;
}

// 도로명 주소(공백 정규화) 기준 중복 차단:
// 같은 도로명 주소가 있을 때 (1) 센터명이 동일하거나 (2) 상세주소(비어있지 않을 때)가 동일하면 409 차단.
// 같은 부지(동일 도로명 주소)라도 센터명과 상세주소가 명확히 다르면 허용.
async function assertNoDuplicateCenter(
  conn,
  { name, address, detailAddress = null, excludeCenterId = null, excludeApplicationId = null, checkApplications = false },
) {
  const normName = normalizeWhitespace(name);
  const normAddress = normalizeWhitespace(address);
  const normDetail = normalizeWhitespace(detailAddress);
  if (!normAddress) return;

  const isMatch = (existingName, existingDetail) => {
    const eName = normalizeWhitespace(existingName);
    const eDetail = normalizeWhitespace(existingDetail);
    if (normName && eName && normName === eName) return true;
    if (normDetail && eDetail && normDetail === eDetail) return true;
    return false;
  };

  const centerParams = [normAddress];
  let centerExcludeSql = '';
  if (excludeCenterId) {
    centerExcludeSql = 'AND id <> ?';
    centerParams.push(excludeCenterId);
  }
  const [existingCenters] = await conn.query(
    `SELECT id, name, detail_address
       FROM center
      WHERE deleted_at IS NULL
        AND REGEXP_REPLACE(TRIM(address), '[[:space:]]+', ' ') = ?
        ${centerExcludeSql}`,
    centerParams,
  );
  if (existingCenters.some(row => isMatch(row.name, row.detail_address))) {
    throw new HttpError(409, 'CONFLICT', DUPLICATE_CENTER_MESSAGE);
  }

  if (checkApplications) {
    const appParams = [normAddress];
    let appExcludeSql = '';
    if (excludeApplicationId) {
      appExcludeSql = 'AND id <> ?';
      appParams.push(excludeApplicationId);
    }
    const [existingApps] = await conn.query(
      `SELECT id, proposed_name, proposed_detail_address
         FROM center_application
        WHERE approval_status IN ('PENDING', 'HELD')
          AND REGEXP_REPLACE(TRIM(proposed_address), '[[:space:]]+', ' ') = ?
          ${appExcludeSql}`,
      appParams,
    );
    if (existingApps.some(row => isMatch(row.proposed_name, row.proposed_detail_address))) {
      throw new HttpError(409, 'CONFLICT', DUPLICATE_CENTER_MESSAGE);
    }
  }
}

export function centersRouter({ db }) {
  const router = Router();

  // ── 공개: 센터 목록·검색 ─────────────────────────────────────────
  router.get('/centers', async (req, res) => {
    const { page, size, offset } = pageParams(req.query);
    const where = [PUBLIC_WHERE];
    const params = [];

    // 검색어: 띄어쓰기로 나눈 모든 단어가 "이름 · 지역 · 주소 · 운동 종목" 중 하나에 부분 일치(LIKE %term%)
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    for (const term of search.split(/\s+/).filter(Boolean).slice(0, 5)) {
      const pattern = likeTerm(term);
      where.push(
        `(CONCAT(c.name, ' ', IFNULL(c.region, ''), ' ', IFNULL(c.address, '')) LIKE ? OR EXISTS (SELECT 1 FROM center_sport cs_s WHERE cs_s.center_id = c.id AND cs_s.sport LIKE ?))`,
      );
      params.push(pattern, pattern);
    }
    const sport = typeof req.query.sport === 'string' ? req.query.sport.trim() : '';
    if (sport) {
      where.push('EXISTS (SELECT 1 FROM center_sport cs WHERE cs.center_id = c.id AND cs.sport = ?)');
      params.push(sport);
    }

    // 거리 검색: 위도·경도를 주면 반경(기본 3km, 최대 50km) 안의 센터만 가까운 순으로
    const latitude = parseNumber(req.query.latitude);
    const longitude = parseNumber(req.query.longitude);
    const radiusKm = parseNumber(req.query.radiusKm) ?? 3;
    const byDistance = latitude !== null || longitude !== null;
    let distanceSelect = '';
    const distanceParams = [];
    if (byDistance) {
      const fieldErrors = {};
      if (!(Math.abs(latitude) <= 90)) fieldErrors.latitude = '위도는 -90 ~ 90 사이 숫자여야 합니다.';
      if (!(Math.abs(longitude) <= 180)) fieldErrors.longitude = '경도는 -180 ~ 180 사이 숫자여야 합니다.';
      if (!(radiusKm > 0 && radiusKm <= 50)) fieldErrors.radiusKm = '반경은 0 초과 50km 이하입니다.';
      if (Object.keys(fieldErrors).length) throw errors.validation(fieldErrors);
      // ST_Distance_Sphere: 지구를 구로 보고 두 지점 사이 직선거리(m)를 계산 (POINT(경도, 위도) 순서)
      distanceSelect = ', ST_Distance_Sphere(POINT(c.longitude, c.latitude), POINT(?, ?)) / 1000 AS distance_km';
      distanceParams.push(longitude, latitude);
      where.push('c.latitude IS NOT NULL AND c.longitude IS NOT NULL'); // 좌표 미확인 센터는 거리 검색에서 제외
      where.push('ST_Distance_Sphere(POINT(c.longitude, c.latitude), POINT(?, ?)) <= ?');
      params.push(longitude, latitude, radiusKm * 1000);
    }

    const whereSql = where.join(' AND ');
    const [[{ total }]] = await db.query(`SELECT COUNT(*) AS total FROM center c WHERE ${whereSql}`, params);
    const [rows] = await db.query(
      `${CENTER_SELECT}${distanceSelect}
         FROM center c
        WHERE ${whereSql}
        ORDER BY ${byDistance ? 'distance_km ASC, c.name ASC' : 'c.name ASC'}
        LIMIT ? OFFSET ?`,
      [...distanceParams, ...params, size, offset],
    );
    res.json({ items: rows.map(toCenterDto), total, page, size });
  });

  // ── 공개: 센터 상세 ──────────────────────────────────────────────
  router.get('/centers/:id', async (req, res) => {
    const [rows] = await db.query(
      `${CENTER_SELECT},
              (SELECT a.contact FROM center_application a
                WHERE a.approved_center_id = c.id
                ORDER BY a.reviewed_at DESC, a.submitted_at DESC LIMIT 1) AS contact
         FROM center c
        WHERE c.id = ? AND ${PUBLIC_WHERE}`,
      [req.params.id],
    );
    if (!rows.length) throw errors.notFound('센터를 찾을 수 없습니다.');

    const [facilityRows] = await db.query(
      `SELECT f.id, f.name, f.type, f.location, f.max_capacity, f.open_time, f.close_time, f.hourly_fee, f.booking_control,
              (SELECT GROUP_CONCAT(fw.weekday ORDER BY fw.weekday SEPARATOR ',')
                 FROM facility_weekday fw WHERE fw.facility_id = f.id) AS weekdays
         FROM facility f
        WHERE f.center_id = ?
          AND f.visibility = 'PUBLIC'
          AND f.restricted = FALSE
          AND f.deleted_at IS NULL
        ORDER BY f.name ASC`,
      [rows[0].id],
    );

    res.json({
      ...toCenterDto(rows[0]),
      contact: rows[0].contact || null,
      publicFacilities: facilityRows.map(toCenterFacilitySummaryDto),
    });
  });

  // ── 회원: 내가 이용 센터로 등록한 센터 목록 ───────────────────────
  router.get('/me/registered-centers', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    const [rows] = await db.query(
      `${CENTER_SELECT}, urc.created_at AS registered_at
         FROM user_registered_center urc
         JOIN center c ON c.id = urc.center_id
        WHERE urc.user_id = ? AND ${PUBLIC_WHERE}
        ORDER BY urc.created_at DESC, c.name ASC`,
      [req.user.id],
    );
    const items = rows.map(row => ({ ...toCenterDto(row), registeredAt: toIso(row.registered_at) }));
    res.json({ items, total: items.length });
  });

  // ── 회원: 이용 센터 등록 (다중 등록 가능, 중복 시 멱등) ───────────
  router.post('/me/registered-centers', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    const centerId = typeof req.body?.centerId === 'string' ? req.body.centerId.trim() : '';
    if (!centerId) throw errors.validation({ centerId: '등록할 센터를 선택해 주세요.' });

    const [centerRows] = await db.query(`${CENTER_SELECT} FROM center c WHERE c.id = ? AND ${PUBLIC_WHERE}`, [centerId]);
    if (!centerRows.length) throw errors.notFound('등록할 센터를 찾을 수 없습니다.');

    const [result] = await db.query(
      'INSERT IGNORE INTO user_registered_center (user_id, center_id) VALUES (?, ?)',
      [req.user.id, centerId],
    );
    const [[link]] = await db.query(
      'SELECT created_at FROM user_registered_center WHERE user_id = ? AND center_id = ?',
      [req.user.id, centerId],
    );
    const dto = { ...toCenterDto(centerRows[0]), registeredAt: toIso(link?.created_at) };
    res.status(result.affectedRows ? 201 : 200).json(dto);
  });

  // ── 회원: 이용 센터 등록 해제 (멱등) ──────────────────────────────
  router.delete('/me/registered-centers/:centerId', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    const centerId = req.params.centerId;
    await db.query(
      'DELETE FROM user_registered_center WHERE user_id = ? AND center_id = ?',
      [req.user.id, centerId],
    );
    res.json({ success: true, centerId });
  });

  // ── 운영자·관리자: 센터 기본 정보 수정 (중복 차단·홈페이지 URL 포함) ──
  async function handleUpdateCenter(req, res) {
    if (req.user?.isGuest) return res.status(200).json(GUEST_CENTER_PREVIEW_RESPONSE);
    const centerId = req.params.id;
    await withTransaction(db, async connection => {
      const [[existing]] = await connection.query(
        'SELECT * FROM center WHERE id = ? AND deleted_at IS NULL FOR UPDATE',
        [centerId],
      );
      if (!existing) throw errors.notFound('센터를 찾을 수 없습니다.');

      if (req.user.role !== 'ADMIN') {
        if (existing.approval_status !== 'APPROVED' || existing.operation_status !== 'ACTIVE') {
          throw errors.forbidden('본인이 운영하는 승인·운영 중인 센터만 수정할 수 있습니다.');
        }
        const [[membership]] = await connection.query(
          `SELECT 1 FROM center_operator
            WHERE center_id = ? AND user_id = ? AND membership_status = 'ACTIVE'
            LIMIT 1`,
          [centerId, req.user.id],
        );
        if (!membership) throw errors.forbidden('본인이 운영하는 센터만 수정할 수 있습니다.');
      }

      const { values, errors: fieldErrors } = validateCenterUpdate(req.body, existing);
      if (Object.keys(fieldErrors).length) throw errors.validation(fieldErrors);

      await assertNoDuplicateCenter(connection, {
        name: values.name,
        address: values.address,
        detailAddress: values.detailAddress,
        excludeCenterId: existing.id,
        checkApplications: false,
      });

      await connection.query(
        `UPDATE center
            SET name = ?, region = ?, address = ?, detail_address = ?, latitude = ?, longitude = ?,
                description = ?, facilities_info = ?, operating_hours = ?, weekday_hours = ?,
                weekend_hours = ?, holidays = ?, website_url = ?, version = version + 1
          WHERE id = ?`,
        [
          values.name, values.region, values.address, values.detailAddress, values.latitude, values.longitude,
          values.description, values.facilities, values.operatingHours, values.weekdayHours,
          values.weekendHours, values.holidays, values.websiteUrl, existing.id,
        ],
      );

      if (values.sports) {
        await connection.query('DELETE FROM center_sport WHERE center_id = ?', [existing.id]);
        for (const sport of values.sports) {
          await connection.query('INSERT INTO center_sport (center_id, sport) VALUES (?, ?)', [existing.id, sport]);
        }
      }
    });

    const [rows] = await db.query(`${CENTER_SELECT} FROM center c WHERE c.id = ?`, [centerId]);
    res.json(toCenterDto(rows[0]));
  }

  router.patch('/centers/:id', requireRole('CENTER_OPERATOR', 'ADMIN'), handleUpdateCenter);
  router.put('/centers/:id', requireRole('CENTER_OPERATOR', 'ADMIN'), handleUpdateCenter);

  // ── 회원: 센터 등록 신청 ─────────────────────────────────────────
  router.post('/center-applications', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    if (req.user?.isGuest) return res.status(200).json(GUEST_CENTER_PREVIEW_RESPONSE);
    const { values, errors: fieldErrors } = validateCenterApplication(req.body);
    if (Object.keys(fieldErrors).length) throw errors.validation(fieldErrors);

    // 기존 등록 센터 및 진행 중인 신청 내역과 도로명 주소 + 센터명/상세주소 중복 차단 (409)
    await assertNoDuplicateCenter(db, {
      name: values.name,
      address: values.address,
      detailAddress: values.detailAddress,
      checkApplications: true,
    });

    const id = randomUUID();
    const imageId = await attachImage(db, req.body?.imageId, req.user.id, 'image');
    const staticMapImageId = await attachImage(db, req.body?.staticMapImageId, req.user.id, 'staticMapImage');
    await db.query(
      `INSERT INTO center_application
         (id, owner_id, proposed_name, proposed_region, proposed_address, proposed_detail_address,
          proposed_latitude, proposed_longitude, proposed_sports, proposed_description, proposed_facilities_info,
          proposed_operating_hours, proposed_weekday_hours, proposed_weekend_hours, proposed_holidays,
          proposed_website_url, representative_name, contact, representative_image_id, static_map_image_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, req.user.id, values.name, values.region, values.address, values.detailAddress,
        values.latitude, values.longitude, JSON.stringify(values.sports), values.description, values.facilities,
        values.operatingHours, values.weekdayHours, values.weekendHours, values.holidays,
        values.websiteUrl, values.representative, values.contact, imageId, staticMapImageId],
    );
    const [rows] = await db.query(`${APPLICATION_SELECT} WHERE a.id = ?`, [id]);
    res.status(201).json(toApplicationDto(rows[0]));
  });

  // ── 회원: 내 신청 목록 ───────────────────────────────────────────
  router.get('/me/center-applications', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    const [rows] = await db.query(`${APPLICATION_SELECT} WHERE a.owner_id = ? ORDER BY a.submitted_at DESC`, [req.user.id]);
    res.json({ items: rows.map(toApplicationDto), total: rows.length });
  });

  // ── 관리자: 신청 목록 ────────────────────────────────────────────
  router.get('/admin/center-applications', requireRole('ADMIN'), async (req, res) => {
    const { page, size, offset } = pageParams(req.query);
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    if (status && !['PENDING', 'HELD', 'APPROVED', 'REJECTED'].includes(status)) throw errors.validation({ status: '상태 값을 확인해 주세요.' });
    const where = status ? 'WHERE a.approval_status = ?' : '';
    const params = status ? [status] : [];
    const [[{ total }]] = await db.query(`SELECT COUNT(*) AS total FROM center_application a ${where}`, params);
    const [rows] = await db.query(`${APPLICATION_SELECT} ${where} ORDER BY a.submitted_at DESC LIMIT ? OFFSET ?`, [...params, size, offset]);
    res.json({ items: rows.map(toApplicationDto), total, page, size });
  });

  // ── 관리자: 승인 / 반려 / 보류 ───────────────────────────────────
  // 승인하면 한 트랜잭션으로: 센터 생성 + 종목 + 운영자 연결 + 신청자 역할 승격 + 신청 상태 + 감사 로그
  router.post('/admin/center-applications/:id/reviews', requireRole('ADMIN'), async (req, res) => {
    const status = req.body?.status;
    if (!['APPROVED', 'REJECTED', 'HELD'].includes(status)) throw errors.validation({ status: '승인(APPROVED), 반려(REJECTED), 보류(HELD) 중 하나를 선택해 주세요.' });
    let reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 1000) : '';
    if (status !== 'APPROVED') {
      const checked = requireReason(reason, status === 'REJECTED' ? '반려 사유를 입력해 주세요.' : '보류 사유를 입력해 주세요.');
      if (checked.error) throw errors.validation({ reason: checked.error });
      reason = checked.value;
    }

    await withTransaction(db, async connection => {
      // FOR UPDATE: 두 관리자가 동시에 처리해도 한 명만 처리되도록 신청 행을 잠금
      const [[app]] = await connection.query('SELECT * FROM center_application WHERE id = ? FOR UPDATE', [req.params.id]);
      if (!app) throw errors.notFound('신청 내역을 찾을 수 없습니다.');
      if (!['PENDING', 'HELD'].includes(app.approval_status)) throw new HttpError(409, 'CONFLICT', '이미 처리된 신청입니다.');
      if (req.body?.version !== undefined && Number(req.body.version) !== app.version) throw new HttpError(409, 'STALE_VERSION', '다른 관리자가 먼저 변경했습니다. 새로고침 후 다시 확인해 주세요.');

      let centerId = null;
      if (status === 'APPROVED') {
        await assertNoDuplicateCenter(connection, {
          name: app.proposed_name,
          address: app.proposed_address,
          detailAddress: app.proposed_detail_address,
          checkApplications: false,
        });
        centerId = randomUUID();
        await connection.query(
          `INSERT INTO center (id, name, region, address, detail_address, latitude, longitude, description, facilities_info,
                               operating_hours, weekday_hours, weekend_hours, holidays, website_url, representative_image_id, static_map_image_id)
           SELECT ?, proposed_name, proposed_region, proposed_address, proposed_detail_address, proposed_latitude, proposed_longitude,
                  proposed_description, proposed_facilities_info, proposed_operating_hours, proposed_weekday_hours,
                  proposed_weekend_hours, proposed_holidays, proposed_website_url, representative_image_id, static_map_image_id
             FROM center_application WHERE id = ?`,
          [centerId, app.id],
        );
        const sports = typeof app.proposed_sports === 'string' ? JSON.parse(app.proposed_sports) : app.proposed_sports;
        for (const sport of sports) await connection.query('INSERT INTO center_sport (center_id, sport) VALUES (?, ?)', [centerId, sport]);
        await connection.query(
          'INSERT INTO center_operator (id, user_id, center_id, granted_by) VALUES (?, ?, ?, ?)',
          [randomUUID(), app.owner_id, centerId, req.user.id],
        );
        // 일반 회원이면 센터 운영자로 승격 (이미 운영자면 그대로)
        const [promoted] = await connection.query(
          "UPDATE `user` SET role = 'CENTER_OPERATOR', version = version + 1 WHERE id = ? AND role = 'USER'",
          [app.owner_id],
        );
        if (promoted.affectedRows) {
          await writeAudit(connection, { actorId: req.user.id, action: 'ROLE_GRANTED', kind: 'MEMBER', targetId: app.owner_id, reason: `센터 승인: ${app.proposed_name}`, previousState: { role: 'USER' }, nextState: { role: 'CENTER_OPERATOR' } });
        }
      }

      await connection.query(
        `UPDATE center_application
            SET approval_status = ?, reviewed_by = ?, reviewed_at = NOW(3), review_reason = ?,
                approved_center_id = ?, version = version + 1
          WHERE id = ?`,
        [status, req.user.id, reason || null, centerId, app.id],
      );
      await writeAudit(connection, {
        actorId: req.user.id, action: status, kind: 'CENTER_APPLICATION', targetId: app.id,
        reason: reason || '승인', previousState: { approvalStatus: app.approval_status }, nextState: { approvalStatus: status, centerId },
      });
    });

    const [rows] = await db.query(`${APPLICATION_SELECT} WHERE a.id = ?`, [req.params.id]);
    res.json(toApplicationDto(rows[0]));
  });

  // ── 관리자: 전체 센터 (운영 중지·삭제 포함) ──────────────────────
  router.get('/admin/centers', requireRole('ADMIN'), async (req, res) => {
    const { page, size, offset } = pageParams(req.query, { defaultSize: 50 });
    const [[{ total }]] = await db.query('SELECT COUNT(*) AS total FROM center');
    const [rows] = await db.query(`${CENTER_SELECT} FROM center c ORDER BY c.name ASC LIMIT ? OFFSET ?`, [size, offset]);
    res.json({ items: rows.map(toManagedCenterDto), total, page, size });
  });

  // ── 관리자: 운영 중지 / 재개 (사유 필수, 감사 로그) ───────────────
  router.patch('/admin/centers/:id/operation', requireRole('ADMIN'), async (req, res) => {
    const suspended = req.body?.suspended;
    if (typeof suspended !== 'boolean') throw errors.validation({ suspended: '중지(true) 또는 재개(false)를 선택해 주세요.' });
    const checked = requireReason(req.body?.reason);
    if (checked.error) throw errors.validation({ reason: checked.error });

    await withTransaction(db, async connection => {
      const [[center]] = await connection.query('SELECT * FROM center WHERE id = ? FOR UPDATE', [req.params.id]);
      if (!center || center.deleted_at) throw errors.notFound('운영 조치할 센터를 찾을 수 없습니다.');
      const current = center.operation_status === 'SUSPENDED';
      if (current === suspended) throw new HttpError(409, 'CONFLICT', suspended ? '이미 운영 중지된 센터입니다.' : '이미 운영 중인 센터입니다.');
      await connection.query(
        `UPDATE center
            SET operation_status = ?, suspended_reason = ?, suspended_at = ?, suspended_by = ?, version = version + 1
          WHERE id = ?`,
        suspended
          ? ['SUSPENDED', checked.value, new Date(), req.user.id, center.id]
          : ['ACTIVE', null, null, null, center.id],
      );
      await writeAudit(connection, {
        actorId: req.user.id, action: suspended ? 'CENTER_SUSPENDED' : 'CENTER_RESUMED', kind: 'CENTER', targetId: center.id,
        reason: checked.value, previousState: { operationStatus: center.operation_status }, nextState: { operationStatus: suspended ? 'SUSPENDED' : 'ACTIVE' },
      });
    });

    const [rows] = await db.query(`${CENTER_SELECT} FROM center c WHERE c.id = ?`, [req.params.id]);
    res.json(toManagedCenterDto(rows[0]));
  });

  return router;
}
