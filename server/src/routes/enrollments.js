import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { withTransaction } from '../db.js';
import { errors, HttpError } from '../errors.js';
import { requireRole } from '../auth/middleware.js';
import { allocateDisplayNumber } from '../numbers.js';
import { PROGRAM_SELECT, programModel } from '../programs/dto.js';
import { applicationStatus, scheduleText } from '../programs/rules.js';
import { ENROLLMENT_SELECT, enrollmentStatus, toEnrollmentDto } from '../programs/enrollments.js';

// 수강 신청 (API-31 ~ 33)
//   회원    POST /programs/:id/applications              수강 신청 (일반 회원만)
//           POST /program-applications/:id/cancel        신청 취소 (첫 수업 시작 전까지)
//           GET  /me/program-applications                내 수강 신청 (?status=active|cancelled)
//   운영자  GET  /operator/programs/:id/applications     신청자 목록 (이름·전화번호 포함)

const CLOSED_CODES = { '정원 마감': 'CAPACITY_EXCEEDED', '모집 예정': 'OUTSIDE_WINDOW', '모집 마감': 'OUTSIDE_WINDOW' };

function statusFilter(value) {
  if (value === 'active') return "AND a.enrollment_status = 'APPLIED'";
  if (value === 'cancelled') return "AND a.enrollment_status = 'CANCELLED'";
  return '';
}

// 수강 신청 저장 (즉시 신청 · 상담 후 확정이 같은 경로를 사용 → 정원 검사가 한 곳에만 있음)
// 반드시 트랜잭션 안에서 호출합니다. 성공하면 새 신청 ID를 돌려줍니다.
//   source = 'DIRECT'       : 즉시 신청 프로그램만, 진행 중 상담이 있으면 거절
//   source = 'CONSULTATION' : 상담 후 신청 프로그램만 (상담 확정에서 호출)
export async function createEnrollment(connection, { userId, programId, source = 'DIRECT', now = new Date() }) {
  // FOR UPDATE: 같은 프로그램에 동시에 신청해도 한 명씩 차례로 처리 → 정원 초과 방지
  const [[locked]] = await connection.query('SELECT id FROM program WHERE id = ? AND deleted_at IS NULL FOR UPDATE', [programId]);
  if (!locked) throw errors.notFound('프로그램을 찾을 수 없습니다.');
  const [[row]] = await connection.query(`${PROGRAM_SELECT} WHERE p.id = ?`, [programId]);
  const program = programModel(row);
  if (!program.publicVisible) throw errors.notFound('프로그램을 찾을 수 없습니다.');
  if (source === 'DIRECT' && program.applicationType === 'consultation') throw new HttpError(409, 'CONSULTATION_REQUIRED', '상담 후 수강 신청하는 프로그램입니다. 상담을 먼저 신청해 주세요.');
  if (source === 'CONSULTATION' && program.applicationType !== 'consultation') throw new HttpError(409, 'CONFLICT', '상담 후 신청 프로그램이 아닙니다. 운영 정보를 다시 확인해 주세요.');

  const { applicationStatus: label } = applicationStatus(program, now);
  if (label !== '신청 가능') throw new HttpError(409, CLOSED_CODES[label] || 'APPLICATION_CLOSED', `신청할 수 없습니다. (${label})`);

  const [[mine]] = await connection.query(
    "SELECT COUNT(*) AS n FROM program_application WHERE user_id = ? AND program_id = ? AND enrollment_status = 'APPLIED'",
    [userId, program.id],
  );
  if (mine.n) throw new HttpError(409, 'ALREADY_APPLIED', '이미 신청한 프로그램입니다.');
  if (source === 'DIRECT') {
    const [[consulting]] = await connection.query(
      "SELECT COUNT(*) AS n FROM consultation WHERE user_id = ? AND program_id = ? AND status IN ('RECEIVED', 'IN_PROGRESS', 'COMPLETED')",
      [userId, program.id],
    );
    if (consulting.n) throw new HttpError(409, 'CONSULTATION_IN_PROGRESS', '진행 중인 상담이 있습니다.');
  }

  const id = randomUUID();
  const displayNumber = await allocateDisplayNumber(connection, 'C', now);
  await connection.query(
    `INSERT INTO program_application
       (id, user_id, program_id, display_number, source, applied_at, fee_snapshot, program_name_snapshot, center_name_snapshot, schedule_snapshot)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, userId, program.id, displayNumber, source, now, program.fee, program.name, program.centerName,
      JSON.stringify({ startDate: program.startDate, endDate: program.endDate, weekdays: program.weekdays, startTime: program.startTime, endTime: program.endTime, text: scheduleText(program) })],
  );
  return id;
}

// 아주 드물게 같은 회원의 동시 요청이 둘 다 통과하면 DB의 UNIQUE(uq_pa_one_active)가 막아 줌
export function duplicateToConflict(error) {
  if (error?.code === 'ER_DUP_ENTRY' && error.sqlMessage?.includes('uq_pa_one_active')) throw new HttpError(409, 'ALREADY_APPLIED', '이미 신청한 프로그램입니다.');
  throw error;
}

export function enrollmentsRouter({ db }) {
  const router = Router();

  // ── 회원·운영자: 수강 신청 ────────────────────────────────────────
  router.post('/programs/:id/applications', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    const id = await withTransaction(db, connection => createEnrollment(connection, { userId: req.user.id, programId: req.params.id }))
      .catch(duplicateToConflict);
    const [[created]] = await db.query(`${ENROLLMENT_SELECT} WHERE a.id = ?`, [id]);
    res.status(201).json(toEnrollmentDto(created));
  });

  // ── 회원·운영자: 신청 취소 (행은 지우지 않고 CANCELLED + 취소 시각, 예약번호 유지) ──
  router.post('/program-applications/:id/cancel', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    await withTransaction(db, async connection => {
      const [[app]] = await connection.query('SELECT * FROM program_application WHERE id = ? FOR UPDATE', [req.params.id]);
      if (!app || app.user_id !== req.user.id) throw errors.notFound('본인의 수강 신청을 찾을 수 없습니다.'); // 남의 신청은 존재 여부도 숨김
      if (req.body?.version !== undefined && Number(req.body.version) !== app.version) throw new HttpError(409, 'STALE_VERSION', '신청 정보가 변경되었습니다. 새로고침 후 다시 시도해 주세요.');
      const [[row]] = await connection.query(`${ENROLLMENT_SELECT} WHERE a.id = ?`, [app.id]);
      const { canCancel, cancelReason } = enrollmentStatus(row);
      if (!canCancel) throw new HttpError(409, 'CANNOT_CANCEL', cancelReason);
      await connection.query(
        "UPDATE program_application SET enrollment_status = 'CANCELLED', cancelled_at = NOW(3), cancelled_by = ?, version = version + 1 WHERE id = ?",
        [req.user.id, app.id],
      );
    });
    const [[row]] = await db.query(`${ENROLLMENT_SELECT} WHERE a.id = ?`, [req.params.id]);
    res.json(toEnrollmentDto(row));
  });

  // ── 회원·운영자: 내 수강 신청 ─────────────────────────────────────
  router.get('/me/program-applications', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    const [rows] = await db.query(
      `${ENROLLMENT_SELECT} WHERE a.user_id = ? ${statusFilter(req.query.status)} ORDER BY a.applied_at DESC`,
      [req.user.id],
    );
    const now = new Date();
    res.json({ items: rows.map(row => toEnrollmentDto(row, { now })), total: rows.length });
  });

  // ── 운영자: 신청자 목록 (본인 센터 프로그램만, 이름·전화번호만 제공) ──
  router.get('/operator/programs/:id/applications', requireRole('CENTER_OPERATOR'), async (req, res) => {
    const [[owned]] = await db.query(
      `SELECT p.id FROM program p
         JOIN center_operator o ON o.center_id = p.center_id AND o.user_id = ? AND o.membership_status = 'ACTIVE'
         JOIN center oc ON oc.id = o.center_id AND oc.deleted_at IS NULL -- 삭제된 센터는 조회 불가 (운영 중지는 회원 연락을 위해 조회 허용)
        WHERE p.id = ? AND p.deleted_at IS NULL`,
      [req.user.id, req.params.id],
    );
    if (!owned) throw errors.forbidden('본인 센터 프로그램의 신청자만 조회할 수 있습니다.');
    const [rows] = await db.query(
      `${ENROLLMENT_SELECT} WHERE a.program_id = ? ${statusFilter(req.query.status)} ORDER BY a.applied_at ASC`,
      [req.params.id],
    );
    const now = new Date();
    res.json({ items: rows.map(row => toEnrollmentDto(row, { now, withMember: true })), total: rows.length });
  });

  return router;
}
