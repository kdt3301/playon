import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { attachImage } from './images.js';
import { withTransaction } from '../db.js';
import { errors, HttpError } from '../errors.js';
import { requireRole } from '../auth/middleware.js';
import { pageParams, writeAudit } from '../audit.js';
import { requireReason } from '../centers/validation.js';
import { allocateDisplayNumber } from '../numbers.js';
import { koreaToday, validDate } from '../programs/rules.js';
import { operatedCenter } from './programs.js';
import { FACILITY_SELECT, PUBLIC_FACILITY_WHERE, RESERVATION_SELECT, facilityModel, toFacilityDto, toReservationDto } from '../facilities/dto.js';
import { bookingCheck, clock, estimateFee, facilitySlots, koreaInstant, reservationFits, reservationPolicy, validateFacility } from '../facilities/rules.js';
import { likeTerm } from '../sql.js';

// 시설 / 대관 예약 (API-34 ~ 45)
//   공개    GET    /facilities                                 목록 (?search&centerId&type&date)
//           GET    /facilities/:id                             상세 (비공개·제한이면 404)
//           GET    /facilities/:id/slots?date=                 날짜별 시간칸 (예약 가능/예약 완료/차단/지난 시간 …)
//           GET    /facilities/:id/slots-range?from&to         기간별 시간칸 (센터 일정 달력용, 최대 42일)
//           GET    /facilities/:id/quote?date&startTime&endTime  예약 가능 여부 + 예상 이용료
//   회원    POST   /facilities/:id/reservations                예약 (USER·CENTER_OPERATOR, F-번호 발급)
//           GET    /me/facility-reservations                   내 시설 예약 (?status=active|cancelled)
//           GET    /me/facility-reservations/:id/slots?date=   예약 변경용 시간칸 (내 예약 시간은 비어 있는 것으로 계산)
//           GET    /me/facility-reservations/:id/quote?date&startTime&endTime  변경용 가능 여부 + 예상 이용료
//           PATCH  /facility-reservations/:id                  예약 변경 (이용 1시간 전까지)
//           POST   /facility-reservations/:id/cancel           예약 취소 (이용 1시간 전까지)
//   운영자  GET    /operator/facilities                        내 센터 시설 (비공개 포함)
//           POST   /facilities                                 등록 → 비공개(PRIVATE), 관리자 승인 후 공개(4-6단계)
//           PATCH  /facilities/:id                             수정
//           GET    /operator/facilities/:id/reservations       예약자 목록 (이름·전화번호)
//           GET    /operator/facilities/:id/blocks             차단 시간 목록
//           POST   /operator/facilities/:id/blocks             시간 차단
//           DELETE /operator/facilities/:id/blocks/:blockId    차단 해제
//   관리자  GET    /admin/facilities                           감독 목록
//           PATCH  /admin/facilities/:id/restriction           강제 제한 / 해제

const ACTIVE_STATUSES = "('CONFIRMED', 'PENDING')"; // 시간을 차지하는 예약 상태

async function loadFacility(connection, id, { lock = false } = {}) {
  if (lock) {
    // 시설 행 잠금: 같은 시설의 예약·차단·수정이 동시에 들어와도 한 건씩 차례로 처리 → 겹치는 예약 방지
    const [[locked]] = await connection.query('SELECT id FROM facility WHERE id = ? AND deleted_at IS NULL FOR UPDATE', [id]);
    if (!locked) return null;
  }
  const [[row]] = await connection.query(`${FACILITY_SELECT} WHERE f.id = ? AND f.deleted_at IS NULL`, [id]);
  return row || null;
}

// 그 날짜에 시간을 차지하고 있는 예약·차단 목록
async function bookingContext(connection, facility, date, { excludeId = null, now = new Date(), withCenter = true } = {}) {
  const [reservations] = await connection.query(
    `SELECT id, reservation_date AS date, start_time, end_time FROM facility_reservation
      WHERE facility_id = ? AND reservation_date = ? AND reservation_status IN ${ACTIVE_STATUSES}`,
    [facility.id, date],
  );
  const [blocks] = await connection.query(
    'SELECT id, blocked_date AS date, start_time, end_time FROM facility_blocked_time WHERE facility_id = ? AND blocked_date = ? AND deleted_at IS NULL',
    [facility.id, date],
  );
  const times = row => ({ id: row.id, date: row.date, startTime: clock(row.start_time), endTime: clock(row.end_time) });
  return { center: withCenter ? facility.center : null, reservations: reservations.map(times), blocks: blocks.map(times), excludeId, now };
}

// 예약 검사 결과 → HTTP 오류
function assertBookable({ errors: fieldErrors, code }) {
  if (code === 'AVAILABLE') return;
  if (code === 'BOOKED') throw new HttpError(409, 'TIME_CONFLICT', fieldErrors.availability);
  if (code === 'BLOCKED') throw new HttpError(409, 'TIME_BLOCKED', fieldErrors.availability);
  if (code === 'CENTER_CLOSED') throw new HttpError(409, 'CENTER_CLOSED', fieldErrors.availability);
  throw errors.validation(fieldErrors);
}

const draftOf = source => ({
  date: typeof source?.date === 'string' ? source.date : '',
  startTime: typeof source?.startTime === 'string' ? source.startTime : '',
  endTime: typeof source?.endTime === 'string' ? source.endTime : '',
});

function statusFilter(value) {
  if (value === 'active') return `AND r.reservation_status IN ${ACTIVE_STATUSES}`;
  if (value === 'cancelled') return "AND r.reservation_status = 'CANCELLED'";
  return '';
}

const toBlockDto = row => ({
  id: row.id, facilityId: row.facility_id, date: row.blocked_date,
  startTime: clock(row.start_time), endTime: clock(row.end_time), reason: row.reason,
  createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
});

export function facilitiesRouter({ db }) {
  const router = Router();

  // 운영자가 이 시설의 센터에 ACTIVE 멤버십이 있는지 (조회용)
  async function ownedFacility(userId, facilityId) {
    const [[row]] = await db.query(
      `SELECT f.id FROM facility f
         JOIN center_operator o ON o.center_id = f.center_id AND o.user_id = ? AND o.membership_status = 'ACTIVE'
         JOIN center oc ON oc.id = o.center_id AND oc.deleted_at IS NULL -- 삭제된 센터는 조회 불가 (운영 중지는 회원 연락을 위해 조회 허용)
        WHERE f.id = ? AND f.deleted_at IS NULL`,
      [userId, facilityId],
    );
    if (!row) throw errors.forbidden('본인 센터의 시설만 관리할 수 있습니다.');
  }

  // ── 공개: 목록 ────────────────────────────────────────────────────
  router.get('/facilities', async (req, res) => {
    const { page, size, offset } = pageParams(req.query);
    const registeredOnly = req.query.registeredOnly === 'true' || req.query.registeredOnly === '1';
    if (registeredOnly && !req.user) return res.json({ items: [], total: 0, page, size });

    const where = [PUBLIC_FACILITY_WHERE];
    const params = [];
    if (registeredOnly) {
      where.push('EXISTS (SELECT 1 FROM user_registered_center urc WHERE urc.user_id = ? AND urc.center_id = f.center_id)');
      params.push(req.user.id);
    }
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    for (const term of search.split(/\s+/).filter(Boolean).slice(0, 5)) {
      where.push("CONCAT(f.name, ' ', f.type, ' ', c.name) LIKE ?");
      params.push(likeTerm(term));
    }
    if (typeof req.query.centerId === 'string' && req.query.centerId) { where.push('f.center_id = ?'); params.push(req.query.centerId); }
    if (typeof req.query.type === 'string' && req.query.type) { where.push('f.type = ?'); params.push(req.query.type); }
    const whereSql = where.join(' AND ');
    const [[{ total }]] = await db.query(`SELECT COUNT(*) AS total FROM facility f JOIN center c ON c.id = f.center_id WHERE ${whereSql}`, params);
    const [rows] = await db.query(`${FACILITY_SELECT} WHERE ${whereSql} ORDER BY c.name, f.name, f.id LIMIT ? OFFSET ?`, [...params, size, offset]);

    // date 를 주면 "그날 예약 가능한 칸이 하나라도 있는지"로 canReserve 계산
    const date = validDate(req.query.date) ? req.query.date : null;
    const now = new Date();
    const items = [];
    for (const row of rows) {
      let canReserve;
      if (date) {
        const facility = facilityModel(row);
        canReserve = facility.bookingControl === 'ACTIVE' && facilitySlots(facility, date, await bookingContext(db, facility, date, { now })).some(slot => slot.available);
      }
      items.push(toFacilityDto(row, { canReserve }));
    }
    res.json({ items, total, page, size });
  });

  // ── 공개: 상세 ────────────────────────────────────────────────────
  router.get('/facilities/:id', async (req, res) => {
    const [[row]] = await db.query(`${FACILITY_SELECT} WHERE f.id = ? AND ${PUBLIC_FACILITY_WHERE}`, [req.params.id]);
    if (!row) throw errors.notFound('시설을 찾을 수 없습니다.');
    res.json(toFacilityDto(row));
  });

  // ── 공개: 날짜별 시간칸 ───────────────────────────────────────────
  router.get('/facilities/:id/slots', async (req, res) => {
    if (!validDate(req.query.date)) throw errors.validation({ date: '날짜를 YYYY-MM-DD 형식으로 입력해 주세요.' });
    const [[row]] = await db.query(`${FACILITY_SELECT} WHERE f.id = ? AND ${PUBLIC_FACILITY_WHERE}`, [req.params.id]);
    if (!row) throw errors.notFound('시설을 찾을 수 없습니다.');
    const facility = facilityModel(row);
    // 예약 접수 중단(PAUSED) 시설은 빈 목록 (프론트와 같음)
    const slots = facility.bookingControl === 'PAUSED' ? [] : facilitySlots(facility, req.query.date, await bookingContext(db, facility, req.query.date));
    res.json({ facilityId: facility.id, date: req.query.date, bookingControl: facility.bookingControl, slots });
  });

  // ── 공개: 기간별 시간칸 (센터 일정 달력용, 최대 42일 = 달력 6주) ──────
  // 날짜마다 /slots 를 부르면 요청이 수십 번 → 기간의 예약·차단을 한 번에 읽어 날짜별로 계산
  router.get('/facilities/:id/slots-range', async (req, res) => {
    const { from, to } = req.query;
    if (!validDate(from) || !validDate(to) || to < from) throw errors.validation({ from: '기간을 YYYY-MM-DD 형식으로 입력해 주세요.' });
    const dates = [];
    for (let day = new Date(`${from}T00:00:00Z`); day.toISOString().slice(0, 10) <= to; day.setUTCDate(day.getUTCDate() + 1)) dates.push(day.toISOString().slice(0, 10));
    if (dates.length > 42) throw errors.validation({ to: '한 번에 최대 42일까지 조회할 수 있습니다.' });
    const [[row]] = await db.query(`${FACILITY_SELECT} WHERE f.id = ? AND ${PUBLIC_FACILITY_WHERE}`, [req.params.id]);
    if (!row) throw errors.notFound('시설을 찾을 수 없습니다.');
    const facility = facilityModel(row);
    const days = Object.fromEntries(dates.map(date => [date, []]));
    if (facility.bookingControl === 'ACTIVE') {
      const [reservations] = await db.query(
        `SELECT id, reservation_date AS date, start_time, end_time FROM facility_reservation
          WHERE facility_id = ? AND reservation_date BETWEEN ? AND ? AND reservation_status IN ${ACTIVE_STATUSES}`,
        [facility.id, from, to],
      );
      const [blocks] = await db.query(
        'SELECT id, blocked_date AS date, start_time, end_time FROM facility_blocked_time WHERE facility_id = ? AND blocked_date BETWEEN ? AND ? AND deleted_at IS NULL',
        [facility.id, from, to],
      );
      const times = r => ({ id: r.id, date: r.date, startTime: clock(r.start_time), endTime: clock(r.end_time) });
      const now = new Date();
      for (const date of dates) {
        days[date] = facilitySlots(facility, date, {
          center: facility.center, now,
          reservations: reservations.filter(r => r.date === date).map(times),
          blocks: blocks.filter(b => b.date === date).map(times),
        });
      }
    }
    res.json({ facilityId: facility.id, from, to, bookingControl: facility.bookingControl, days });
  });

  // ── 공개: 예약 가능 여부 + 예상 이용료 (예약 확인 창용) ─────────────
  router.get('/facilities/:id/quote', async (req, res) => {
    const [[row]] = await db.query(`${FACILITY_SELECT} WHERE f.id = ? AND ${PUBLIC_FACILITY_WHERE}`, [req.params.id]);
    if (!row) throw errors.notFound('시설을 찾을 수 없습니다.');
    const facility = facilityModel(row);
    const draft = draftOf(req.query);
    if (facility.bookingControl === 'PAUSED') return res.json({ available: false, errors: { availability: '예약 접수가 중단된 시설입니다.' }, estimatedFee: null });
    const context = validDate(draft.date) ? await bookingContext(db, facility, draft.date) : {};
    const { errors: fieldErrors, code } = bookingCheck(facility, draft, context);
    const available = code === 'AVAILABLE';
    res.json({ available, errors: fieldErrors, estimatedFee: available ? estimateFee(facility.hourlyFee, draft.startTime, draft.endTime) : null });
  });

  // ── 회원·운영자: 예약 ─────────────────────────────────────────────
  // 한 트랜잭션: 시설 행 잠금 → 운영 요일·시간·단위·센터 상태 확인 → 겹치는 예약·차단 확인 → 예약번호 발급 → 저장
  router.post('/facilities/:id/reservations', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    const id = randomUUID();
    const draft = draftOf(req.body);
    await withTransaction(db, async connection => {
      const row = await loadFacility(connection, req.params.id, { lock: true });
      const facility = row && facilityModel(row);
      if (!facility?.publicVisible) throw errors.notFound('시설을 찾을 수 없습니다.');
      if (facility.bookingControl === 'PAUSED') throw new HttpError(409, 'BOOKING_PAUSED', '예약 접수가 중단된 시설입니다.');
      const now = new Date();
      if (validDate(draft.date)) assertBookable(bookingCheck(facility, draft, await bookingContext(connection, facility, draft.date, { now })));
      else throw errors.validation({ date: '오늘 이후의 유효한 날짜를 선택해 주세요.' });

      const displayNumber = await allocateDisplayNumber(connection, 'F', now);
      await connection.query(
        `INSERT INTO facility_reservation (id, user_id, facility_id, display_number, reservation_date, start_time, end_time, reservation_status, estimated_fee, applied_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'CONFIRMED', ?, ?)`,
        [id, req.user.id, facility.id, displayNumber, draft.date, draft.startTime, draft.endTime, estimateFee(facility.hourlyFee, draft.startTime, draft.endTime), now],
      );
    });
    const [[created]] = await db.query(`${RESERVATION_SELECT} WHERE r.id = ?`, [id]);
    res.status(201).json(toReservationDto(created));
  });

  // ── 회원·운영자: 내 시설 예약 ─────────────────────────────────────
  router.get('/me/facility-reservations', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    const [rows] = await db.query(
      `${RESERVATION_SELECT} WHERE r.user_id = ? ${statusFilter(req.query.status)} ORDER BY r.reservation_date DESC, r.start_time DESC`,
      [req.user.id],
    );
    const now = new Date();
    res.json({ items: rows.map(row => toReservationDto(row, { now })), total: rows.length });
  });

  // 본인 예약 하나 (남의 예약이면 존재 여부도 숨김)
  async function myReservation(connection, userId, id, { lock = false } = {}) {
    const [[row]] = await connection.query(`SELECT * FROM facility_reservation WHERE id = ? ${lock ? 'FOR UPDATE' : ''}`, [id]);
    if (!row || row.user_id !== userId) throw errors.notFound('본인의 시설 예약을 찾을 수 없습니다.');
    return row;
  }
  const policyOf = (row, now) => reservationPolicy({ reservationStatus: row.reservation_status, date: row.reservation_date, startTime: clock(row.start_time), endTime: clock(row.end_time) }, now);

  // ── 회원·운영자: 예약 변경용 시간칸 ───────────────────────────────
  router.get('/me/facility-reservations/:id/slots', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    if (!validDate(req.query.date)) throw errors.validation({ date: '날짜를 YYYY-MM-DD 형식으로 입력해 주세요.' });
    const reservation = await myReservation(db, req.user.id, req.params.id);
    const policy = policyOf(reservation);
    if (!policy.canEdit) throw new HttpError(409, 'CANNOT_CHANGE', policy.reason);
    const [[row]] = await db.query(`${FACILITY_SELECT} WHERE f.id = ? AND ${PUBLIC_FACILITY_WHERE}`, [reservation.facility_id]);
    if (!row) throw errors.notFound('시설을 찾을 수 없습니다.');
    const facility = facilityModel(row);
    const slots = facility.bookingControl === 'PAUSED' ? [] : facilitySlots(facility, req.query.date, await bookingContext(db, facility, req.query.date, { excludeId: reservation.id }));
    res.json({ facilityId: facility.id, date: req.query.date, bookingControl: facility.bookingControl, slots });
  });

  // ── 회원·운영자: 예약 변경용 가능 여부 + 예상 이용료 ──────────────
  router.get('/me/facility-reservations/:id/quote', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    const reservation = await myReservation(db, req.user.id, req.params.id);
    const policy = policyOf(reservation);
    if (!policy.canEdit) return res.json({ available: false, errors: { availability: policy.reason }, estimatedFee: null });
    const [[row]] = await db.query(`${FACILITY_SELECT} WHERE f.id = ? AND ${PUBLIC_FACILITY_WHERE}`, [reservation.facility_id]);
    if (!row) throw errors.notFound('시설을 찾을 수 없습니다.');
    const facility = facilityModel(row);
    if (facility.bookingControl === 'PAUSED') return res.json({ available: false, errors: { availability: '예약 접수가 중단된 시설입니다.' }, estimatedFee: null });
    const draft = draftOf(req.query);
    const context = validDate(draft.date) ? await bookingContext(db, facility, draft.date, { excludeId: reservation.id }) : {};
    const { errors: fieldErrors, code } = bookingCheck(facility, draft, context);
    const available = code === 'AVAILABLE';
    res.json({ available, errors: fieldErrors, estimatedFee: available ? estimateFee(facility.hourlyFee, draft.startTime, draft.endTime) : null });
  });

  // ── 회원·운영자: 예약 변경 (예약번호 유지, 이용료 다시 계산) ──────
  router.patch('/facility-reservations/:id', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    const draft = draftOf(req.body);
    await withTransaction(db, async connection => {
      const found = await myReservation(connection, req.user.id, req.params.id);
      // 잠금 순서: 시설 → 예약 (새 예약과 같은 순서라 교착 상태를 피함)
      const row = await loadFacility(connection, found.facility_id, { lock: true });
      const reservation = await myReservation(connection, req.user.id, req.params.id, { lock: true });
      if (req.body?.version !== undefined && Number(req.body.version) !== reservation.version) throw new HttpError(409, 'STALE_VERSION', '예약 정보가 변경되었습니다. 새로고침 후 다시 시도해 주세요.');
      const now = new Date();
      const policy = policyOf(reservation, now);
      if (!policy.canEdit) throw new HttpError(409, 'CANNOT_CHANGE', policy.reason);
      const facility = row && facilityModel(row);
      if (!facility?.publicVisible || facility.bookingControl === 'PAUSED') throw new HttpError(409, 'BOOKING_PAUSED', '예약 접수가 중단된 시설이라 변경할 수 없습니다.');
      if (!validDate(draft.date)) throw errors.validation({ date: '변경할 예약 날짜를 선택해 주세요.' });
      assertBookable(bookingCheck(facility, draft, await bookingContext(connection, facility, draft.date, { excludeId: reservation.id, now })));
      await connection.query(
        `UPDATE facility_reservation SET reservation_date = ?, start_time = ?, end_time = ?, estimated_fee = ?, version = version + 1 WHERE id = ?`,
        [draft.date, draft.startTime, draft.endTime, estimateFee(facility.hourlyFee, draft.startTime, draft.endTime), reservation.id],
      );
    });
    const [[updated]] = await db.query(`${RESERVATION_SELECT} WHERE r.id = ?`, [req.params.id]);
    res.json(toReservationDto(updated));
  });

  // ── 회원·운영자: 예약 취소 (행은 남기고 CANCELLED + 취소 시각, 예약번호 유지) ──
  router.post('/facility-reservations/:id/cancel', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    await withTransaction(db, async connection => {
      const reservation = await myReservation(connection, req.user.id, req.params.id, { lock: true });
      if (req.body?.version !== undefined && Number(req.body.version) !== reservation.version) throw new HttpError(409, 'STALE_VERSION', '예약 정보가 변경되었습니다. 새로고침 후 다시 시도해 주세요.');
      const policy = policyOf(reservation);
      if (!policy.canCancel) throw new HttpError(409, 'CANNOT_CANCEL', policy.reason);
      await connection.query(
        "UPDATE facility_reservation SET reservation_status = 'CANCELLED', cancelled_at = NOW(3), cancelled_by = ?, version = version + 1 WHERE id = ?",
        [req.user.id, reservation.id],
      );
    });
    const [[row]] = await db.query(`${RESERVATION_SELECT} WHERE r.id = ?`, [req.params.id]);
    res.json(toReservationDto(row));
  });

  // ── 운영자: 내 센터 시설 (비공개 포함) ────────────────────────────
  router.get('/operator/facilities', requireRole('CENTER_OPERATOR'), async (req, res) => {
    const where = ['f.deleted_at IS NULL', "EXISTS (SELECT 1 FROM center_operator o JOIN center oc ON oc.id = o.center_id AND oc.deleted_at IS NULL WHERE o.center_id = f.center_id AND o.user_id = ? AND o.membership_status = 'ACTIVE')"];
    const params = [req.user.id];
    if (typeof req.query.centerId === 'string' && req.query.centerId) { where.push('f.center_id = ?'); params.push(req.query.centerId); }
    const [rows] = await db.query(`${FACILITY_SELECT} WHERE ${where.join(' AND ')} ORDER BY f.created_at DESC`, params);
    res.json({ items: rows.map(row => toFacilityDto(row, { manager: true })), total: rows.length });
  });

  // ── 운영자: 등록 (공개 여부 직접 제어 가능, 미지정 시 PRIVATE) ────
  router.post('/facilities', requireRole('CENTER_OPERATOR'), async (req, res) => {
    const centerId = typeof req.body?.centerId === 'string' ? req.body.centerId : '';
    if (!centerId) throw errors.validation({ centerId: '소속 센터를 선택해 주세요.' });
    const { values, errors: fieldErrors } = validateFacility(req.body);
    if (Object.keys(fieldErrors).length) throw errors.validation(fieldErrors);
    const initialVisibility = req.body?.visibility === 'PUBLIC' || req.body?.public === true ? 'PUBLIC' : 'PRIVATE';
    const id = randomUUID();
    await withTransaction(db, async connection => {
      if (!(await operatedCenter(connection, req.user.id, centerId))) throw errors.forbidden('본인이 운영하는 승인된 센터에만 시설을 등록할 수 있습니다.');
      const imageId = await attachImage(connection, req.body?.imageId, req.user.id, 'image');
      await connection.query(
        `INSERT INTO facility (id, center_id, name, type, description, rules, location, max_capacity, open_time, close_time, slot_minutes, hourly_fee,
                               visibility, booking_control, created_by, updated_by, image_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, centerId, values.name, values.type, values.description, values.rules, values.location, values.maxCapacity,
          values.openTime, values.closeTime, values.slotMinutes, values.hourlyFee, initialVisibility, values.managementStatus, req.user.id, req.user.id, imageId],
      );
      for (const day of values.weekdays) await connection.query('INSERT INTO facility_weekday (facility_id, weekday) VALUES (?, ?)', [id, day]);
    });
    res.status(201).json(toFacilityDto(await loadFacility(db, id), { manager: true }));
  });

  // ── 운영자: 시설 활성화(공개) / 비활성화(비공개) 즉시 전환 ───────
  router.patch('/facilities/:id/visibility', requireRole('CENTER_OPERATOR'), async (req, res) => {
    const rawPublic = req.body?.public;
    const rawVis = req.body?.visibility;
    const desiredPublic = typeof rawPublic === 'boolean'
      ? rawPublic
      : rawVis === 'PUBLIC'
        ? true
        : rawVis === 'PRIVATE'
          ? false
          : null;
    if (desiredPublic === null) throw errors.validation({ public: '활성화(true) 또는 비활성화(false)를 선택해 주세요.' });
    const nextVisibility = desiredPublic ? 'PUBLIC' : 'PRIVATE';

    await withTransaction(db, async connection => {
      const row = await loadFacility(connection, req.params.id, { lock: true });
      if (!row) throw errors.notFound('시설을 찾을 수 없습니다.');
      if (!(await operatedCenter(connection, req.user.id, row.center_id))) {
        throw errors.forbidden('본인 센터의 시설만 상태를 변경할 수 있습니다.');
      }
      if (row.restricted && desiredPublic) {
        throw new HttpError(409, 'CONFLICT', '관리자가 강제 제한한 시설은 운영자가 활성화할 수 없습니다.');
      }
      if (row.visibility === nextVisibility) return;
      await connection.query(
        'UPDATE facility SET visibility = ?, updated_by = ?, version = version + 1 WHERE id = ?',
        [nextVisibility, req.user.id, row.id],
      );
      await writeAudit(connection, {
        actorId: req.user.id,
        action: desiredPublic ? 'FACILITY_ACTIVATED' : 'FACILITY_DEACTIVATED',
        kind: 'FACILITY',
        targetId: row.id,
        reason: desiredPublic ? '운영자 직접 활성화(공개)' : '운영자 직접 비활성화(비공개)',
        previousState: { visibility: row.visibility },
        nextState: { visibility: nextVisibility },
      });
    });
    res.json(toFacilityDto(await loadFacility(db, req.params.id), { manager: true }));
  });

  // ── 운영자: 수정 ──────────────────────────────────────────────────
  const TRACKED = { name: '시설명', type: '시설 유형', description: '시설 설명', rules: '이용 안내', location: '위치', maxCapacity: '최대 인원', hourlyFee: '시간당 이용료', weekdays: '운영 요일', openTime: '시작 시간', closeTime: '종료 시간', slotMinutes: '예약 단위', managementStatus: '예약 접수' };
  router.patch('/facilities/:id', requireRole('CENTER_OPERATOR'), async (req, res) => {
    await withTransaction(db, async connection => {
      const row = await loadFacility(connection, req.params.id, { lock: true });
      if (!row) throw errors.notFound('수정할 시설을 찾을 수 없습니다.');
      const current = facilityModel(row);
      if (!(await operatedCenter(connection, req.user.id, current.centerId))) throw errors.forbidden('본인 센터의 시설만 수정할 수 있습니다.');
      if (req.body?.version !== undefined && Number(req.body.version) !== current.version) throw new HttpError(409, 'STALE_VERSION', '다른 곳에서 먼저 수정했습니다. 새로고침 후 다시 시도해 주세요.');
      if (req.body?.centerId !== undefined && req.body.centerId !== current.centerId) throw errors.validation({ centerId: '시설의 소속 센터는 변경할 수 없습니다.' });

      const before = { ...current, managementStatus: current.bookingControl };
      const { values, errors: fieldErrors } = validateFacility(req.body, before);
      if (Object.keys(fieldErrors).length) throw errors.validation(fieldErrors);
      // 이미지: 보내지 않으면 그대로, null 이면 제거, 새 ID면 본인이 올린 이미지인지 확인
      const imageId = req.body?.imageId === undefined || req.body.imageId === row.image_id ? row.image_id : await attachImage(connection, req.body.imageId, req.user.id, 'image');
      const changed = Object.keys(TRACKED).filter(key => JSON.stringify(before[key]) !== JSON.stringify(values[key]));

      // 운영 요일·시간·단위를 바꿀 때 앞으로 남은 예약이 새 조건 밖으로 벗어나면 막음 (프론트와 같음)
      if (changed.some(key => ['weekdays', 'openTime', 'closeTime', 'slotMinutes'].includes(key))) {
        const [upcoming] = await connection.query(
          `SELECT reservation_date AS date, start_time, end_time FROM facility_reservation
            WHERE facility_id = ? AND reservation_date >= ? AND reservation_status IN ${ACTIVE_STATUSES}`,
          [current.id, koreaToday()],
        );
        const now = new Date();
        const broken = upcoming
          .map(r => ({ date: r.date, startTime: clock(r.start_time), endTime: clock(r.end_time) }))
          .filter(r => koreaInstant(r.date, r.endTime) > now) // 오늘이라도 이미 끝난 예약은 검사하지 않음
          .filter(r => !reservationFits(values, r));
        if (broken.length) throw new HttpError(409, 'RESERVATION_CONFLICT', `기존 예약 ${broken.length}건이 운영 시간/요일/단위 밖으로 벗어나도록 수정할 수 없습니다.`);
      }

      const nextVisibility = req.body?.visibility === 'PUBLIC' || req.body?.visibility === 'PRIVATE'
        ? req.body.visibility
        : current.visibility;
      if (current.restricted && nextVisibility === 'PUBLIC') {
        throw new HttpError(409, 'CONFLICT', '관리자가 강제 제한한 시설은 활성화할 수 없습니다.');
      }
      await connection.query(
        `UPDATE facility SET name = ?, type = ?, description = ?, rules = ?, location = ?, max_capacity = ?, open_time = ?, close_time = ?,
                             slot_minutes = ?, hourly_fee = ?, visibility = ?, booking_control = ?, image_id = ?, updated_by = ?, version = version + 1
          WHERE id = ?`,
        [values.name, values.type, values.description, values.rules, values.location, values.maxCapacity, values.openTime, values.closeTime,
          values.slotMinutes, values.hourlyFee, nextVisibility, values.managementStatus, imageId, req.user.id, current.id],
      );
      if (changed.includes('weekdays')) {
        await connection.query('DELETE FROM facility_weekday WHERE facility_id = ?', [current.id]);
        for (const day of values.weekdays) await connection.query('INSERT INTO facility_weekday (facility_id, weekday) VALUES (?, ?)', [current.id, day]);
      }
      if (changed.length) {
        await writeAudit(connection, {
          actorId: req.user.id, action: 'FACILITY_UPDATED', kind: 'FACILITY', targetId: current.id,
          reason: changed.map(key => TRACKED[key]).join(', ') + ' 변경',
          previousState: Object.fromEntries(changed.map(key => [key, before[key]])),
          nextState: Object.fromEntries(changed.map(key => [key, values[key]])),
        });
      }
    });
    res.json(toFacilityDto(await loadFacility(db, req.params.id), { manager: true }));
  });

  // ── 운영자: 예약자 목록 (이름·전화번호만 제공) ─────────────────────
  router.get('/operator/facilities/:id/reservations', requireRole('CENTER_OPERATOR'), async (req, res) => {
    await ownedFacility(req.user.id, req.params.id);
    const where = ['r.facility_id = ?'];
    const params = [req.params.id];
    if (validDate(req.query.date)) { where.push('r.reservation_date = ?'); params.push(req.query.date); }
    const [rows] = await db.query(
      `${RESERVATION_SELECT} WHERE ${where.join(' AND ')} ${statusFilter(req.query.status)} ORDER BY r.reservation_date, r.start_time`,
      params,
    );
    const now = new Date();
    res.json({ items: rows.map(row => toReservationDto(row, { now, withMember: true })), total: rows.length });
  });

  // ── 운영자: 차단 시간 목록 (기본: 오늘 이후, 해제된 것 제외) ───────
  router.get('/operator/facilities/:id/blocks', requireRole('CENTER_OPERATOR'), async (req, res) => {
    await ownedFacility(req.user.id, req.params.id);
    const from = validDate(req.query.from) ? req.query.from : koreaToday();
    const [rows] = await db.query(
      `SELECT * FROM facility_blocked_time WHERE facility_id = ? AND deleted_at IS NULL AND blocked_date >= ?
        ORDER BY blocked_date, start_time`,
      [req.params.id, from],
    );
    res.json({ items: rows.map(toBlockDto), total: rows.length });
  });

  // ── 운영자: 시간 차단 (이미 예약된 시간은 차단 불가) ───────────────
  router.post('/operator/facilities/:id/blocks', requireRole('CENTER_OPERATOR'), async (req, res) => {
    const draft = draftOf(req.body);
    const reason = typeof req.body?.reason === 'string' && req.body.reason.trim() ? req.body.reason.trim() : null;
    const id = randomUUID();
    await withTransaction(db, async connection => {
      const row = await loadFacility(connection, req.params.id, { lock: true });
      if (!row) throw errors.notFound('시설을 찾을 수 없습니다.');
      const facility = facilityModel(row);
      if (!(await operatedCenter(connection, req.user.id, facility.centerId))) throw errors.forbidden('본인 센터의 시설만 관리할 수 있습니다.');
      if (!validDate(draft.date)) throw errors.validation({ date: '오늘 이후의 유효한 날짜를 선택해 주세요.' });
      const check = bookingCheck(facility, draft, await bookingContext(connection, facility, draft.date, { withCenter: false }));
      if (check.code === 'BOOKED') throw new HttpError(409, 'TIME_CONFLICT', '이미 예약된 시간은 차단할 수 없습니다. 예약을 먼저 확인해 주세요.');
      if (check.code === 'BLOCKED') throw new HttpError(409, 'TIME_BLOCKED', '이미 차단된 시간과 겹칩니다.');
      assertBookable(check);
      await connection.query(
        'INSERT INTO facility_blocked_time (id, facility_id, blocked_date, start_time, end_time, reason, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [id, facility.id, draft.date, draft.startTime, draft.endTime, reason, req.user.id],
      );
    });
    const [[created]] = await db.query('SELECT * FROM facility_blocked_time WHERE id = ?', [id]);
    res.status(201).json(toBlockDto(created));
  });

  // ── 운영자: 차단 해제 (행은 남기고 해제 시각·해제한 사람 기록) ─────
  router.delete('/operator/facilities/:id/blocks/:blockId', requireRole('CENTER_OPERATOR'), async (req, res) => {
    await withTransaction(db, async connection => {
      const row = await loadFacility(connection, req.params.id, { lock: true });
      if (!row) throw errors.notFound('시설을 찾을 수 없습니다.');
      if (!(await operatedCenter(connection, req.user.id, row.center_id))) throw errors.forbidden('본인 센터의 시설만 관리할 수 있습니다.');
      const [result] = await connection.query(
        'UPDATE facility_blocked_time SET deleted_at = NOW(3), deleted_by = ? WHERE id = ? AND facility_id = ? AND deleted_at IS NULL',
        [req.user.id, req.params.blockId, row.id],
      );
      if (!result.affectedRows) throw errors.notFound('차단 내역을 찾을 수 없습니다.');
    });
    res.json({ id: req.params.blockId, removed: true });
  });

  // ── 관리자: 감독 목록 ─────────────────────────────────────────────
  router.get('/admin/facilities', requireRole('ADMIN'), async (req, res) => {
    const { page, size, offset } = pageParams(req.query, { defaultSize: 50 });
    const where = ['f.deleted_at IS NULL'];
    const params = [];
    if (typeof req.query.centerId === 'string' && req.query.centerId) { where.push('f.center_id = ?'); params.push(req.query.centerId); }
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    if (search) { where.push('(f.name LIKE ? OR c.name LIKE ?)'); params.push(likeTerm(search), likeTerm(search)); }
    const whereSql = where.join(' AND ');
    const [[{ total }]] = await db.query(`SELECT COUNT(*) AS total FROM facility f JOIN center c ON c.id = f.center_id WHERE ${whereSql}`, params);
    const [rows] = await db.query(`${FACILITY_SELECT} WHERE ${whereSql} ORDER BY f.created_at DESC LIMIT ? OFFSET ?`, [...params, size, offset]);
    res.json({ items: rows.map(row => toFacilityDto(row, { manager: true })), total, page, size });
  });

  // ── 관리자: 강제 제한 / 해제 (프로그램과 같은 방식, 사유 필수, 감사 로그) ──
  router.patch('/admin/facilities/:id/restriction', requireRole('ADMIN'), async (req, res) => {
    const restricted = req.body?.restricted;
    if (typeof restricted !== 'boolean') throw errors.validation({ restricted: '제한(true) 또는 해제(false)를 선택해 주세요.' });
    const checked = requireReason(req.body?.reason);
    if (checked.error) throw errors.validation({ reason: checked.error });
    await withTransaction(db, async connection => {
      const [[facility]] = await connection.query('SELECT * FROM facility WHERE id = ? AND deleted_at IS NULL FOR UPDATE', [req.params.id]);
      if (!facility) throw errors.notFound('조치할 시설을 찾을 수 없습니다.');
      if (Boolean(facility.restricted) === restricted) throw new HttpError(409, 'CONFLICT', restricted ? '이미 제한된 시설입니다.' : '제한된 시설이 아닙니다.');
      if (restricted) {
        await connection.query('UPDATE facility SET restricted = TRUE, restricted_reason = ?, restricted_at = NOW(3), restricted_by = ?, version = version + 1 WHERE id = ?', [checked.value, req.user.id, facility.id]);
      } else {
        await connection.query("UPDATE facility SET restricted = FALSE, restricted_reason = NULL, restricted_at = NULL, restricted_by = NULL, version = version + 1 WHERE id = ?", [facility.id]);
      }
      await writeAudit(connection, {
        actorId: req.user.id, action: restricted ? 'FORCE_RESTRICTED' : 'RESTRICTION_LIFTED', kind: 'FACILITY', targetId: facility.id, reason: checked.value,
        previousState: { restricted: Boolean(facility.restricted), visibility: facility.visibility },
        nextState: { restricted, visibility: facility.visibility }, // 해제하면 제한 전 공개 상태 그대로 (승인 없이 공개되지 않음)
      });
    });
    res.json(toFacilityDto(await loadFacility(db, req.params.id), { manager: true }));
  });

  return router;
}
