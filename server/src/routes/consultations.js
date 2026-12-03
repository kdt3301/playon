import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { withTransaction } from '../db.js';
import { errors, HttpError } from '../errors.js';
import { requireRole } from '../auth/middleware.js';
import { allocateDisplayNumber } from '../numbers.js';
import { PROGRAM_SELECT, programModel } from '../programs/dto.js';
import { applicationStatus } from '../programs/rules.js';
import { ENROLLMENT_SELECT, toEnrollmentDto } from '../programs/enrollments.js';
import { RESERVATION_SELECT, toReservationDto } from '../facilities/dto.js';
import { CONSULTATION_SELECT, toConsultationDto } from '../consultations/dto.js';
import { ACTIVE_STATUSES, CONSENT_VERSION, OPERATOR_TRANSITIONS, STATUS_LABEL, statusCode, validateConsultation } from '../consultations/rules.js';
import { createEnrollment, duplicateToConflict } from './enrollments.js';
import { operatedCenter } from './programs.js';

// 상담 (API-46 ~ 52) + 나의 예약 현황
//   회원    POST  /programs/:id/consultations       상담 신청 (상담 후 신청 프로그램, S-번호)
//           GET   /me/consultations                 내 상담 (?status=active|closed)
//           POST  /consultations/:id/cancel         상담 취소 (접수·진행 중·완료 상태에서)
//           POST  /consultations/:id/confirm        수강 확정 (상담 완료 후 본인 동의 → 수강 신청과 같은 경로)
//           GET   /me/reservations                  나의 예약 현황 (수강 + 대관 + 상담 합친 목록)
//           GET   /me/reservations/:key             예약 하나 (ID 또는 예약번호 C-/F-/S-)
//   운영자  GET   /operator/consultations           내 센터 상담 (?status&programId, 메모·기록 포함)
//           PATCH /operator/consultations/:id       상태 변경·메모 (수강 확정은 불가)

const ACTIVE_SQL = `('${ACTIVE_STATUSES.join("', '")}')`;
const CLOSED_CODES = { '정원 마감': 'CAPACITY_EXCEEDED', '모집 예정': 'OUTSIDE_WINDOW', '모집 마감': 'OUTSIDE_WINDOW' };

function statusFilter(value) {
  if (value === 'active') return `AND s.status IN ${ACTIVE_SQL}`;
  if (value === 'closed') return "AND s.status IN ('CONFIRMED', 'CANCELLED')";
  const code = statusCode(value);
  return code ? `AND s.status = '${code}'` : ''; // code 는 고정된 5개 값 중 하나라 안전
}

// 상태가 바뀔 때마다 기록 한 줄 추가
const addHistory = (connection, consultationId, status, userId) => connection.query(
  'INSERT INTO consultation_history (id, consultation_id, status, changed_by) VALUES (?, ?, ?, ?)',
  [randomUUID(), consultationId, status, userId],
);

async function loadHistory(db, ids) {
  if (!ids.length) return new Map();
  const [rows] = await db.query('SELECT consultation_id, status, changed_at FROM consultation_history WHERE consultation_id IN (?) ORDER BY changed_at, id', [ids]);
  const map = new Map(ids.map(id => [id, []]));
  for (const row of rows) map.get(row.consultation_id).push(row);
  return map;
}

export function consultationsRouter({ db }) {
  const router = Router();

  const loadOne = async (connection, id) => (await connection.query(`${CONSULTATION_SELECT} WHERE s.id = ?`, [id]))[0][0] || null;
  // 본인 상담 하나 (남의 상담이면 존재 여부도 숨김)
  async function myConsultation(connection, userId, id, { lock = false } = {}) {
    const [[row]] = await connection.query(`SELECT * FROM consultation WHERE id = ? ${lock ? 'FOR UPDATE' : ''}`, [id]);
    if (!row || row.user_id !== userId) throw errors.notFound('본인의 상담을 찾을 수 없습니다.');
    return row;
  }
  const checkVersion = (body, row) => {
    if (body?.version !== undefined && Number(body.version) !== row.version) throw new HttpError(409, 'STALE_VERSION', '상담 정보가 변경되었습니다. 새로고침 후 다시 시도해 주세요.');
  };

  // ── 회원·운영자: 상담 신청 ────────────────────────────────────────
  router.post('/programs/:id/consultations', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    const { values, errors: fieldErrors } = validateConsultation(req.body);
    if (Object.keys(fieldErrors).length) throw errors.validation(fieldErrors);
    const id = randomUUID();
    await withTransaction(db, async connection => {
      // 프로그램 행 잠금: 같은 회원이 두 번 눌러도 상담이 하나만 생기도록 차례로 처리
      const [[locked]] = await connection.query('SELECT id FROM program WHERE id = ? AND deleted_at IS NULL FOR UPDATE', [req.params.id]);
      if (!locked) throw errors.notFound('프로그램을 찾을 수 없습니다.');
      const [[row]] = await connection.query(`${PROGRAM_SELECT} WHERE p.id = ?`, [req.params.id]);
      const program = programModel(row);
      if (!program.publicVisible) throw errors.notFound('프로그램을 찾을 수 없습니다.');
      if (program.applicationType !== 'consultation') throw new HttpError(409, 'DIRECT_APPLICATION', '즉시 수강 신청하는 프로그램입니다. 상담 없이 바로 신청해 주세요.');
      const now = new Date();
      const { applicationStatus: label } = applicationStatus(program, now);
      if (label !== '신청 가능') throw new HttpError(409, CLOSED_CODES[label] || 'APPLICATION_CLOSED', `상담을 신청할 수 없습니다. (${label})`);

      const [[enrolled]] = await connection.query("SELECT COUNT(*) AS n FROM program_application WHERE user_id = ? AND program_id = ? AND enrollment_status = 'APPLIED'", [req.user.id, program.id]);
      if (enrolled.n) throw new HttpError(409, 'ALREADY_APPLIED', '이미 수강 신청한 프로그램입니다.');
      const [[active]] = await connection.query(`SELECT COUNT(*) AS n FROM consultation WHERE user_id = ? AND program_id = ? AND status IN ${ACTIVE_SQL}`, [req.user.id, program.id]);
      if (active.n) throw new HttpError(409, 'CONSULTATION_IN_PROGRESS', '이미 진행 중인 상담이 있습니다.');

      const displayNumber = await allocateDisplayNumber(connection, 'S', now);
      await connection.query(
        `INSERT INTO consultation (id, program_id, user_id, center_id, display_number, contact, method, preferred_contact_time, message, consented_at, consent_version, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, program.id, req.user.id, program.centerId, displayNumber, values.contact, values.method, values.preferredContactTime, values.message, now, CONSENT_VERSION, now],
      );
      await addHistory(connection, id, 'RECEIVED', req.user.id);
    });
    res.status(201).json(toConsultationDto(await loadOne(db, id)));
  });

  // ── 회원·운영자: 내 상담 ──────────────────────────────────────────
  router.get('/me/consultations', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    const [rows] = await db.query(`${CONSULTATION_SELECT} WHERE s.user_id = ? ${statusFilter(req.query.status)} ORDER BY s.created_at DESC`, [req.user.id]);
    res.json({ items: rows.map(row => toConsultationDto(row)), total: rows.length });
  });

  // ── 회원·운영자: 상담 취소 ────────────────────────────────────────
  router.post('/consultations/:id/cancel', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    await withTransaction(db, async connection => {
      const row = await myConsultation(connection, req.user.id, req.params.id, { lock: true });
      checkVersion(req.body, row);
      if (!ACTIVE_STATUSES.includes(row.status)) throw new HttpError(409, 'CANNOT_CANCEL', `취소할 수 없는 상담입니다. (${STATUS_LABEL[row.status]})`);
      await connection.query("UPDATE consultation SET status = 'CANCELLED', cancelled_at = NOW(3), version = version + 1 WHERE id = ?", [row.id]);
      await addHistory(connection, row.id, 'CANCELLED', req.user.id);
    });
    res.json(toConsultationDto(await loadOne(db, req.params.id)));
  });

  // ── 회원·운영자: 수강 확정 (상담 완료 + 본인 동의) ────────────────
  // 한 트랜잭션: 프로그램 잠금 → 상담 잠금 → 수강 신청 생성(즉시 신청과 같은 함수, 정원 검사 포함) → 상담을 수강 확정으로
  router.post('/consultations/:id/confirm', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    const applicationId = await withTransaction(db, async connection => {
      const found = await myConsultation(connection, req.user.id, req.params.id);
      // 잠금 순서: 프로그램 → 상담 (수강 신청과 같은 순서라 교착 상태를 피함)
      await connection.query('SELECT id FROM program WHERE id = ? FOR UPDATE', [found.program_id]);
      const row = await myConsultation(connection, req.user.id, req.params.id, { lock: true });
      checkVersion(req.body, row);
      if (row.status !== 'COMPLETED' || row.confirmed_application_id) throw new HttpError(409, 'CANNOT_CONFIRM', '상담 완료 후 본인만 수강 확정에 동의할 수 있습니다.');
      const [[program]] = await connection.query('SELECT center_id FROM program WHERE id = ?', [row.program_id]);
      if (program.center_id !== row.center_id) throw new HttpError(409, 'CONFLICT', '운영 정보를 다시 확인해 주세요.');

      const id = await createEnrollment(connection, { userId: req.user.id, programId: row.program_id, source: 'CONSULTATION' });
      await connection.query("UPDATE consultation SET status = 'CONFIRMED', confirmed_application_id = ?, version = version + 1 WHERE id = ?", [id, row.id]);
      await addHistory(connection, row.id, 'CONFIRMED', req.user.id);
      return id;
    }).catch(duplicateToConflict);
    const [[enrollment]] = await db.query(`${ENROLLMENT_SELECT} WHERE a.id = ?`, [applicationId]);
    res.status(201).json({ enrollment: toEnrollmentDto(enrollment), consultation: toConsultationDto(await loadOne(db, req.params.id)) });
  });

  // ── 운영자: 내 센터 상담 (메모·기록·회원 연락처 포함) ───────────────
  router.get('/operator/consultations', requireRole('CENTER_OPERATOR'), async (req, res) => {
    const where = ["EXISTS (SELECT 1 FROM center_operator o JOIN center oc ON oc.id = o.center_id AND oc.deleted_at IS NULL WHERE o.center_id = s.center_id AND o.user_id = ? AND o.membership_status = 'ACTIVE')"];
    const params = [req.user.id];
    if (typeof req.query.programId === 'string' && req.query.programId) { where.push('s.program_id = ?'); params.push(req.query.programId); }
    if (typeof req.query.centerId === 'string' && req.query.centerId) { where.push('s.center_id = ?'); params.push(req.query.centerId); }
    const [rows] = await db.query(`${CONSULTATION_SELECT} WHERE ${where.join(' AND ')} ${statusFilter(req.query.status)} ORDER BY s.created_at DESC`, params);
    const history = await loadHistory(db, rows.map(row => row.id));
    res.json({ items: rows.map(row => toConsultationDto(row, { operator: true, history: history.get(row.id) })), total: rows.length });
  });

  // ── 운영자: 상태 변경·메모 ────────────────────────────────────────
  router.patch('/operator/consultations/:id', requireRole('CENTER_OPERATOR'), async (req, res) => {
    const next = req.body?.status === undefined ? null : statusCode(req.body.status);
    const memo = req.body?.memo;
    if (req.body?.status !== undefined && !next) throw errors.validation({ status: '상담 상태를 확인해 주세요.' });
    if (memo !== undefined && (typeof memo !== 'string' || memo.length > 1000)) throw errors.validation({ memo: '메모는 1000자 이내로 입력해 주세요.' });
    if (!next && memo === undefined) throw errors.validation({ status: '변경할 상태나 메모를 입력해 주세요.' });

    await withTransaction(db, async connection => {
      const [[row]] = await connection.query('SELECT * FROM consultation WHERE id = ? FOR UPDATE', [req.params.id]);
      if (!row) throw errors.notFound('상담을 찾을 수 없습니다.');
      if (!(await operatedCenter(connection, req.user.id, row.center_id))) throw errors.forbidden('본인 센터의 상담만 처리할 수 있습니다.');
      checkVersion(req.body, row);
      if (['CONFIRMED', 'CANCELLED'].includes(row.status)) throw new HttpError(409, 'CONSULTATION_CLOSED', `이미 끝난 상담입니다. (${STATUS_LABEL[row.status]})`);
      if (next && next !== row.status && !(OPERATOR_TRANSITIONS[row.status] || []).includes(next)) {
        throw new HttpError(409, 'INVALID_TRANSITION', '허용되지 않은 상담 상태 변경입니다. 회원 동의 없이 수강 확정할 수 없습니다.');
      }
      const status = next || row.status;
      await connection.query(
        `UPDATE consultation SET status = ?, memo = ?, cancelled_at = ${status === 'CANCELLED' ? 'NOW(3)' : 'cancelled_at'}, version = version + 1 WHERE id = ?`,
        [status, typeof memo === 'string' ? memo.trim() : row.memo, row.id],
      );
      if (status !== row.status) await addHistory(connection, row.id, status, req.user.id);
    });
    const row = await loadOne(db, req.params.id);
    const history = await loadHistory(db, [row.id]);
    res.json(toConsultationDto(row, { operator: true, history: history.get(row.id) }));
  });

  // ── 회원: 나의 예약 현황 (수강 + 대관 + 상담) ──────────────────────
  // 프론트 programStore.getMyReservations 와 같은 모양: kind, name, date, time + 각 종류의 필드
  async function myReservations(userId) {
    const now = new Date();
    const [[enrollments], [facilities], [consultations]] = await Promise.all([
      db.query(`${ENROLLMENT_SELECT} WHERE a.user_id = ?`, [userId]),
      db.query(`${RESERVATION_SELECT} WHERE r.user_id = ?`, [userId]),
      db.query(`${CONSULTATION_SELECT} WHERE s.user_id = ?`, [userId]),
    ]);
    const items = [
      ...enrollments.map(row => { const dto = toEnrollmentDto(row, { now }); return { ...dto, name: dto.programName }; }),
      ...facilities.map(row => { const dto = toReservationDto(row, { now }); return { ...dto, name: dto.facilityName }; }),
      ...consultations.map(row => { const dto = toConsultationDto(row); return { ...dto, name: dto.programName, appliedAt: dto.createdAt }; }),
    ];
    // 최근에 바뀐 것부터 (프론트 정렬과 같음)
    return items.sort((a, b) => (b.updatedAt || b.appliedAt || '').localeCompare(a.updatedAt || a.appliedAt || '') || `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  }

  router.get('/me/reservations', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    const items = await myReservations(req.user.id);
    res.json({ items, total: items.length });
  });

  router.get('/me/reservations/:key', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    const item = (await myReservations(req.user.id)).find(row => row.id === req.params.key || row.displayNumber === req.params.key);
    if (!item) throw errors.notFound('본인의 예약을 찾을 수 없습니다.');
    res.json(item);
  });

  return router;
}
