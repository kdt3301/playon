import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { withTransaction } from '../db.js';
import { errors, HttpError } from '../errors.js';
import { requireRole } from '../auth/middleware.js';
import { pageParams, writeAudit } from '../audit.js';
import { requireReason } from '../centers/validation.js';
import { koreaDate } from '../auth/userDto.js';
import { koreaToday } from '../programs/rules.js';
import { operatedCenter } from './programs.js';
import { toIso, likeTerm } from '../sql.js';

// 승인·관리자 (API-53 ~ 62)
//   운영자  POST  /approval-requests                       승인 요청 (프로그램·시설 공개/비공개 전환, 센터 삭제)
//   운영자  GET   /approval-requests                       내 센터 요청 현황 (관리자가 부르면 전체)
//   관리자  POST  /admin/approval-requests/:id/reviews     승인 / 반려 / 보류 (승인하면 실제 반영)
//           PATCH /admin/programs/:id/visibility           관리자가 직접 공개/비공개 전환 (사유 필수)
//           PATCH /admin/facilities/:id/visibility
//           GET   /admin/members                           회원 목록 (이메일 가림)
//           PATCH /admin/members/:id/restriction           회원 이용 제한 / 해제 (제한하면 즉시 로그아웃)
//           GET   /admin/audit-logs                        관리자·운영 조치 기록

const KINDS = { program: 'PROGRAM', facility: 'FACILITY', center: 'CENTER' };
const TABLE = { PROGRAM: 'program', FACILITY: 'facility' }; // 테이블 이름은 이 고정 값에서만 고름
const KIND_LABEL = { CENTER: '센터 삭제', PROGRAM: '프로그램', FACILITY: '시설' };
const REVIEW_STATUSES = ['APPROVED', 'REJECTED', 'HELD'];

// 요청 조회 SQL: 대상 이름(프로그램/시설/센터)과 요청자·처리자 이름을 함께
const REQUEST_SELECT = `
  SELECT r.*, c.name AS center_name,
         COALESCE(p.name, f.name, c.name) AS target_name,
         q.display_name AS requester_name, v.display_name AS reviewer_name
    FROM approval_request r
    JOIN center c ON c.id = r.center_id
    LEFT JOIN program p  ON r.kind = 'PROGRAM'  AND p.id = r.target_id
    LEFT JOIN facility f ON r.kind = 'FACILITY' AND f.id = r.target_id
    JOIN \`user\` q ON q.id = r.requester_id
    LEFT JOIN \`user\` v ON v.id = r.reviewer_id`;

function toRequestDto(row, { warnings } = {}) {
  const dto = {
    id: row.id,
    number: Number(row.request_number),
    displayNumber: `A-${String(row.request_number).padStart(4, '0')}`, // 프론트 화면 표기
    kind: row.kind.toLowerCase(),
    kindLabel: KIND_LABEL[row.kind],
    targetId: row.target_id,
    targetName: row.target_name,
    centerId: row.center_id,
    centerName: row.center_name,
    requesterId: row.requester_id,
    requesterName: row.requester_name,
    desiredPublic: row.desired_public === null ? (row.kind === 'CENTER' ? false : null) : Boolean(row.desired_public),
    basePublic: row.base_public === null ? null : Boolean(row.base_public),
    reason: row.reason,
    status: row.status,
    reviewerId: row.reviewer_id,
    reviewerName: row.reviewer_name,
    reviewReason: row.review_reason,
    createdAt: toIso(row.created_at),
    reviewedAt: toIso(row.reviewed_at),
  };
  if (warnings) dto.warnings = warnings;
  return dto;
}

// 센터 삭제 전 경고: 앞으로 남은 대관 예약, 진행 중 상담, 아직 끝나지 않은 수강 신청 (프론트 getWarnings 와 같은 목적)
async function centerWarnings(db, centerId) {
  const today = koreaToday();
  const [reservations] = await db.query(
    `SELECT r.reservation_date AS date, r.start_time, r.end_time, f.name FROM facility_reservation r JOIN facility f ON f.id = r.facility_id
      WHERE f.center_id = ? AND r.reservation_date >= ? AND r.reservation_status IN ('CONFIRMED', 'PENDING') ORDER BY r.reservation_date, r.start_time`,
    [centerId, today],
  );
  const [consultations] = await db.query(
    "SELECT display_number FROM consultation WHERE center_id = ? AND status IN ('RECEIVED', 'IN_PROGRESS', 'COMPLETED') ORDER BY created_at",
    [centerId],
  );
  const [enrollments] = await db.query(
    `SELECT p.name, COUNT(*) AS n FROM program_application a JOIN program p ON p.id = a.program_id
      WHERE p.center_id = ? AND a.enrollment_status = 'APPLIED' AND p.end_date >= ? GROUP BY p.id, p.name ORDER BY p.name`,
    [centerId, today],
  );
  return [
    ...reservations.map(r => `예약 ${r.date} ${String(r.start_time).slice(0, 5)} ~ ${String(r.end_time).slice(0, 5)} (${r.name})`),
    ...consultations.map(c => `진행 중 상담 ${c.display_number}`),
    ...enrollments.map(e => `수강 신청 ${e.n}명 (${e.name})`),
  ];
}

// 프로그램·시설 공개 여부를 바꾸고 감사 로그를 남기는 공통 함수 (승인 반영·관리자 직접 전환에서 사용)
async function setVisibility(connection, { kind, row, desiredPublic, actorId, reason, requestId = null, action }) {
  await connection.query(`UPDATE ${TABLE[kind]} SET visibility = ?, updated_by = ?, version = version + 1 WHERE id = ?`, [desiredPublic ? 'PUBLIC' : 'PRIVATE', actorId, row.id]);
  await writeAudit(connection, {
    requestId, actorId, action, kind, targetId: row.id, reason,
    previousState: { visibility: row.visibility }, nextState: { visibility: desiredPublic ? 'PUBLIC' : 'PRIVATE' },
  });
}

export function governanceRouter({ db }) {
  const router = Router();
  const loadRequest = async (connection, id) => (await connection.query(`${REQUEST_SELECT} WHERE r.id = ?`, [id]))[0][0] || null;

  // ── 운영자: 승인 요청 ─────────────────────────────────────────────
  router.post('/approval-requests', requireRole('CENTER_OPERATOR'), async (req, res) => {
    const kind = KINDS[String(req.body?.kind || '').toLowerCase()];
    const targetId = typeof (req.body?.targetId ?? req.body?.id) === 'string' ? (req.body.targetId ?? req.body.id) : '';
    const desired = req.body?.public ?? req.body?.desiredPublic;
    const fieldErrors = {};
    if (!kind) fieldErrors.kind = '요청 유형을 확인해 주세요.';
    if (!targetId) fieldErrors.targetId = '요청할 대상을 선택해 주세요.';
    if (kind && kind !== 'CENTER' && typeof desired !== 'boolean') fieldErrors.public = '공개(true) 또는 비공개(false)를 선택해 주세요.';
    const checked = requireReason(req.body?.reason, '요청 사유를 입력해 주세요.');
    if (checked.error) fieldErrors.reason = checked.error;
    if (Object.keys(fieldErrors).length) throw errors.validation(fieldErrors);

    const id = randomUUID();
    await withTransaction(db, async connection => {
      let centerId, version, basePublic = null;
      if (kind === 'CENTER') {
        const [[center]] = await connection.query('SELECT id, version FROM center WHERE id = ? AND deleted_at IS NULL FOR UPDATE', [targetId]);
        if (!center) throw errors.notFound('요청할 대상을 찾을 수 없습니다.');
        centerId = center.id;
        version = center.version;
      } else {
        const [[target]] = await connection.query(`SELECT * FROM ${TABLE[kind]} WHERE id = ? AND deleted_at IS NULL FOR UPDATE`, [targetId]);
        if (!target) throw errors.notFound('요청할 대상을 찾을 수 없습니다.');
        if (target.restricted) throw new HttpError(409, 'RESTRICTED', '관리자 제한 중에는 공개 변경을 요청할 수 없습니다.');
        basePublic = target.visibility === 'PUBLIC';
        if (basePublic === desired) throw new HttpError(409, 'NO_CHANGE', desired ? '이미 공개된 대상입니다.' : '이미 비공개인 대상입니다.');
        centerId = target.center_id;
        version = target.version;
      }
      if (!(await operatedCenter(connection, req.user.id, centerId))) throw errors.forbidden('본인이 운영하는 승인된 센터의 대상만 요청할 수 있습니다.');
      const [[pending]] = await connection.query("SELECT COUNT(*) AS n FROM approval_request WHERE kind = ? AND target_id = ? AND status IN ('PENDING', 'HELD')", [kind, targetId]);
      if (pending.n) throw new HttpError(409, 'REQUEST_PENDING', '같은 대상의 승인 요청이 이미 대기 중입니다.');
      await connection.query(
        `INSERT INTO approval_request (id, kind, target_id, center_id, requester_id, requested_target_version, base_public, desired_public, reason)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, kind, targetId, centerId, req.user.id, version, basePublic, kind === 'CENTER' ? null : desired, checked.value],
      );
    }).catch(error => {
      // 동시에 두 번 요청해도 UNIQUE(uq_approval_one_active)가 대기 요청을 1건으로 지켜 줌
      if (error?.code === 'ER_DUP_ENTRY' && error.sqlMessage?.includes('uq_approval_one_active')) throw new HttpError(409, 'REQUEST_PENDING', '같은 대상의 승인 요청이 이미 대기 중입니다.');
      throw error;
    });
    res.status(201).json(toRequestDto(await loadRequest(db, id)));
  });

  // ── 요청 목록: 운영자는 본인 센터, 관리자는 전체 (+ 센터 삭제 대기 건 경고) ──
  router.get('/approval-requests', requireRole('CENTER_OPERATOR', 'ADMIN'), async (req, res) => {
    const admin = req.user.role === 'ADMIN';
    const where = [];
    const params = [];
    if (!admin) {
      where.push("EXISTS (SELECT 1 FROM center_operator o WHERE o.center_id = r.center_id AND o.user_id = ? AND o.membership_status = 'ACTIVE')");
      params.push(req.user.id);
    }
    if (typeof req.query.status === 'string' && ['PENDING', 'HELD', 'APPROVED', 'REJECTED'].includes(req.query.status)) { where.push('r.status = ?'); params.push(req.query.status); }
    if (KINDS[req.query.kind]) { where.push('r.kind = ?'); params.push(KINDS[req.query.kind]); }
    const [rows] = await db.query(`${REQUEST_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY r.request_number DESC`, params);
    const items = [];
    for (const row of rows) {
      const warnings = admin && row.kind === 'CENTER' && ['PENDING', 'HELD'].includes(row.status) ? await centerWarnings(db, row.center_id) : undefined;
      items.push(toRequestDto(row, { warnings }));
    }
    res.json({ items, total: items.length });
  });

  // ── 관리자: 승인 / 반려 / 보류 ────────────────────────────────────
  // 승인하면 한 트랜잭션에서: 대상 잠금 → 상태 재확인 → 공개 전환 또는 센터 삭제 → 요청 처리 → 감사 로그
  router.post('/admin/approval-requests/:id/reviews', requireRole('ADMIN'), async (req, res) => {
    const status = req.body?.status;
    if (!REVIEW_STATUSES.includes(status)) throw errors.validation({ status: '승인(APPROVED), 반려(REJECTED), 보류(HELD) 중에서 선택해 주세요.' });
    let reviewReason = null;
    if (status !== 'APPROVED' || (typeof req.body?.reason === 'string' && req.body.reason.trim())) {
      const checked = requireReason(req.body?.reason, status === 'APPROVED' ? undefined : '반려·보류 사유를 입력해 주세요.');
      if (checked.error) throw errors.validation({ reason: checked.error });
      reviewReason = checked.value;
    }

    await withTransaction(db, async connection => {
      const [[request]] = await connection.query('SELECT * FROM approval_request WHERE id = ? FOR UPDATE', [req.params.id]);
      if (!request) throw errors.notFound('승인 요청을 찾을 수 없습니다.');
      if (!['PENDING', 'HELD'].includes(request.status)) throw new HttpError(409, 'ALREADY_REVIEWED', '이미 처리된 승인 요청입니다.');
      if (status === request.status) throw new HttpError(409, 'CONFLICT', '이미 보류 중인 요청입니다.');

      if (status === 'APPROVED') {
        // 요청한 운영자가 아직 그 센터를 운영하는지 (그사이 운영자에서 빠졌으면 승인 불가)
        if (!(await operatedCenter(connection, request.requester_id, request.center_id, { lock: request.kind === 'CENTER' }))) {
          throw new HttpError(409, 'STATE_CHANGED', '대상 존재·소유권·센터 상태를 다시 확인해 주세요.');
        }
        if (request.kind === 'CENTER') {
          // 센터 삭제: 행은 지우지 않고 삭제 시각 + 운영 중지 (공개 목록·예약에서 모두 빠짐, 기존 기록은 보존)
          await connection.query(
            "UPDATE center SET deleted_at = NOW(3), operation_status = 'SUSPENDED', suspended_at = NOW(3), suspended_reason = ?, suspended_by = ?, version = version + 1 WHERE id = ?",
            [request.reason, req.user.id, request.center_id],
          );
          await writeAudit(connection, {
            requestId: request.id, actorId: req.user.id, action: 'CENTER_DELETED', kind: 'CENTER', targetId: request.center_id,
            reason: reviewReason || request.reason, previousState: { deleted: false }, nextState: { deleted: true, operationStatus: 'SUSPENDED' },
          });
          // 삭제된 센터의 다른 대기 요청(프로그램·시설 공개 전환)은 더 이상 승인할 수 없으므로 자동 반려
          const AUTO_REASON = '센터 삭제 승인으로 자동 반려되었습니다.';
          const [others] = await connection.query(
            "SELECT id, kind, target_id FROM approval_request WHERE center_id = ? AND id <> ? AND status IN ('PENDING', 'HELD') FOR UPDATE",
            [request.center_id, request.id],
          );
          for (const other of others) {
            await connection.query("UPDATE approval_request SET status = 'REJECTED', reviewer_id = ?, reviewed_at = NOW(3), review_reason = ? WHERE id = ?", [req.user.id, AUTO_REASON, other.id]);
            await writeAudit(connection, { requestId: other.id, actorId: req.user.id, action: 'REQUEST_REJECTED', kind: other.kind, targetId: other.target_id, reason: AUTO_REASON });
          }
          // 해당 센터 운영자 중 남은 활성(미삭제·승인) 운영 센터가 더 이상 없는 경우 일반 회원(USER) 권한으로 자동 복귀
          const [operators] = await connection.query(
            "SELECT DISTINCT user_id FROM center_operator WHERE center_id = ? AND membership_status = 'ACTIVE'",
            [request.center_id],
          );
          for (const op of operators) {
            const [[{ remaining }]] = await connection.query(
              `SELECT COUNT(*) AS remaining
                 FROM center_operator o
                 JOIN center c ON c.id = o.center_id
                WHERE o.user_id = ?
                  AND o.membership_status = 'ACTIVE'
                  AND c.deleted_at IS NULL
                  AND c.approval_status = 'APPROVED'`,
              [op.user_id],
            );
            if (remaining === 0) {
              const [demoted] = await connection.query(
                "UPDATE `user` SET role = 'USER', version = version + 1 WHERE id = ? AND role = 'CENTER_OPERATOR'",
                [op.user_id],
              );
              if (demoted.affectedRows > 0) {
                await writeAudit(connection, {
                  requestId: request.id,
                  actorId: req.user.id,
                  action: 'ROLE_REVOKED',
                  kind: 'MEMBER',
                  targetId: op.user_id,
                  reason: `센터 삭제 승인으로 운영 센터 없음: ${request.reason}`,
                  previousState: { role: 'CENTER_OPERATOR' },
                  nextState: { role: 'USER' },
                });
              }
            }
          }
        } else {
          const [[target]] = await connection.query(`SELECT * FROM ${TABLE[request.kind]} WHERE id = ? AND deleted_at IS NULL FOR UPDATE`, [request.target_id]);
          if (!target) throw new HttpError(409, 'STATE_CHANGED', '요청 대상을 찾을 수 없습니다.');
          // 요청 뒤에 관리자 제한이 걸렸거나 공개 상태가 이미 바뀌었으면 충돌
          if (target.restricted || (target.visibility === 'PUBLIC') !== Boolean(request.base_public)) {
            throw new HttpError(409, 'STATE_CHANGED', '관리자 제한 또는 공개 상태 변경과 충돌합니다. 요청을 반려해 주세요.');
          }
          await setVisibility(connection, {
            kind: request.kind, row: target, desiredPublic: Boolean(request.desired_public), actorId: req.user.id,
            reason: reviewReason || request.reason, requestId: request.id, action: request.desired_public ? 'MADE_PUBLIC' : 'MADE_PRIVATE',
          });
        }
      } else {
        await writeAudit(connection, {
          requestId: request.id, actorId: req.user.id, action: status === 'REJECTED' ? 'REQUEST_REJECTED' : 'REQUEST_HELD',
          kind: request.kind, targetId: request.target_id, reason: reviewReason,
        });
      }
      await connection.query(
        'UPDATE approval_request SET status = ?, reviewer_id = ?, reviewed_at = NOW(3), review_reason = ? WHERE id = ?',
        [status, req.user.id, reviewReason, request.id],
      );
    });
    res.json(toRequestDto(await loadRequest(db, req.params.id)));
  });

  // ── 관리자: 직접 공개/비공개 전환 (프론트 activateFacility/deactivateFacility 의 관리자 경로) ──
  for (const [kind, path] of [['PROGRAM', 'programs'], ['FACILITY', 'facilities']]) {
    router.patch(`/admin/${path}/:id/visibility`, requireRole('ADMIN'), async (req, res) => {
      const desired = req.body?.public;
      if (typeof desired !== 'boolean') throw errors.validation({ public: '공개(true) 또는 비공개(false)를 선택해 주세요.' });
      const checked = requireReason(req.body?.reason);
      if (checked.error) throw errors.validation({ reason: checked.error });
      await withTransaction(db, async connection => {
        const [[target]] = await connection.query(`SELECT * FROM ${TABLE[kind]} WHERE id = ? AND deleted_at IS NULL FOR UPDATE`, [req.params.id]);
        if (!target) throw errors.notFound('대상을 찾을 수 없습니다.');
        if (target.restricted) throw new HttpError(409, 'RESTRICTED', '강제 제한 중입니다. 제한 해제를 먼저 진행해 주세요.');
        if ((target.visibility === 'PUBLIC') === desired) throw new HttpError(409, 'NO_CHANGE', desired ? '이미 공개 상태입니다.' : '이미 비공개 상태입니다.');
        // 대기 중인 운영자 요청은 이 조치로 의미가 없어지므로, 승인 시 STATE_CHANGED 로 걸러짐
        await setVisibility(connection, { kind, row: target, desiredPublic: desired, actorId: req.user.id, reason: checked.value, action: desired ? 'MADE_PUBLIC' : 'MADE_PRIVATE' });
      });
      const [[row]] = await db.query(`SELECT id, visibility, restricted, version FROM ${TABLE[kind]} WHERE id = ?`, [req.params.id]);
      res.json({ id: row.id, visibility: row.visibility, managementStatus: row.visibility === 'PRIVATE' ? 'INACTIVE' : undefined, restricted: Boolean(row.restricted), version: row.version });
    });
  }

  // ── 관리자: 회원 목록 (이메일 가림) ───────────────────────────────
  const STATUS_LABEL = { ACTIVE: '정상', RESTRICTED: '이용 제한', WITHDRAWN: '탈퇴' };
  const maskEmail = email => (email ? email.replace(/^(.).*(@.*)$/, '$1***$2') : '');
  const toMemberDto = row => ({
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    maskedEmail: maskEmail(row.email),
    role: row.role,
    accountStatus: STATUS_LABEL[row.account_status], // 프론트 화면 문구
    accountStatusCode: row.account_status,
    restrictionReason: row.restricted_reason || '',
    restrictedAt: toIso(row.restricted_at),
    joinedAt: row.joined_at instanceof Date ? koreaDate(row.joined_at) : row.joined_at,
    lastLoginAt: toIso(row.last_login_at),
  });

  router.get('/admin/members', requireRole('ADMIN'), async (req, res) => {
    const { page, size, offset } = pageParams(req.query, { defaultSize: 50 });
    const where = ['1 = 1'];
    const params = [];
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    if (search) { where.push('(u.display_name LIKE ? OR u.username LIKE ? OR u.email LIKE ?)'); params.push(likeTerm(search), likeTerm(search), likeTerm(search)); }
    if (['USER', 'CENTER_OPERATOR', 'ADMIN'].includes(req.query.role)) { where.push('u.role = ?'); params.push(req.query.role); }
    if (['ACTIVE', 'RESTRICTED', 'WITHDRAWN'].includes(req.query.status)) { where.push('u.account_status = ?'); params.push(req.query.status); }
    const whereSql = where.join(' AND ');
    const [[{ total }]] = await db.query(`SELECT COUNT(*) AS total FROM \`user\` u WHERE ${whereSql}`, params);
    const [rows] = await db.query(`SELECT u.* FROM \`user\` u WHERE ${whereSql} ORDER BY u.joined_at DESC, u.id LIMIT ? OFFSET ?`, [...params, size, offset]);
    res.json({ items: rows.map(toMemberDto), total, page, size });
  });

  // ── 관리자: 회원 이용 제한 / 해제 (기존 예약·신청은 그대로 둠) ─────
  router.patch('/admin/members/:id/restriction', requireRole('ADMIN'), async (req, res) => {
    const restricted = req.body?.restricted;
    if (typeof restricted !== 'boolean') throw errors.validation({ restricted: '제한(true) 또는 해제(false)를 선택해 주세요.' });
    const checked = requireReason(req.body?.reason);
    if (checked.error) throw errors.validation({ reason: checked.error });
    if (req.params.id === req.user.id) throw new HttpError(409, 'SELF_ACTION', '현재 관리자 본인의 계정은 제한할 수 없습니다.');
    await withTransaction(db, async connection => {
      const [[member]] = await connection.query('SELECT * FROM `user` WHERE id = ? FOR UPDATE', [req.params.id]);
      if (!member) throw errors.notFound('회원을 찾을 수 없습니다.');
      if (member.account_status === 'WITHDRAWN') throw new HttpError(409, 'CONFLICT', '탈퇴한 회원입니다.');
      if ((member.account_status === 'RESTRICTED') === restricted) throw new HttpError(409, 'CONFLICT', restricted ? '이미 이용 제한된 회원입니다.' : '이용 제한된 회원이 아닙니다.');
      if (restricted) {
        await connection.query("UPDATE `user` SET account_status = 'RESTRICTED', restricted_reason = ?, restricted_at = NOW(3), restricted_by = ?, version = version + 1 WHERE id = ?", [checked.value, req.user.id, member.id]);
        // 즉시 로그아웃: 이 회원의 살아 있는 세션을 모두 끊음
        await connection.query('UPDATE auth_session SET revoked_at = NOW(3) WHERE user_id = ? AND revoked_at IS NULL', [member.id]);
      } else {
        await connection.query("UPDATE `user` SET account_status = 'ACTIVE', restricted_reason = NULL, restricted_at = NULL, restricted_by = NULL, version = version + 1 WHERE id = ?", [member.id]);
      }
      await writeAudit(connection, {
        actorId: req.user.id, action: restricted ? 'MEMBER_RESTRICTED' : 'MEMBER_UNRESTRICTED', kind: 'MEMBER', targetId: member.id, reason: checked.value,
        previousState: { accountStatus: member.account_status }, nextState: { accountStatus: restricted ? 'RESTRICTED' : 'ACTIVE' },
      });
    });
    const [[row]] = await db.query('SELECT * FROM `user` WHERE id = ?', [req.params.id]);
    res.json(toMemberDto(row));
  });

  // ── 관리자: 조치 기록 ─────────────────────────────────────────────
  const ACTION_LABEL = {
    APPROVED: '센터 등록 승인', REJECTED: '센터 등록 반려', HELD: '센터 등록 보류', ROLE_GRANTED: '운영자 권한 부여', ROLE_REVOKED: '운영자 권한 해제', // 센터 등록·삭제 심사
    CENTER_SUSPENDED: '센터 운영 중지', CENTER_RESUMED: '센터 운영 재개', CENTER_DELETED: '센터 삭제',
    PROGRAM_UPDATED: '프로그램 수정', FACILITY_UPDATED: '시설 수정',
    PROGRAM_ACTIVATED: '프로그램 활성화', PROGRAM_DEACTIVATED: '프로그램 비활성화',
    FACILITY_ACTIVATED: '시설 활성화', FACILITY_DEACTIVATED: '시설 비활성화',
    FORCE_RESTRICTED: '강제 제한', RESTRICTION_LIFTED: '제한 해제',
    MADE_PUBLIC: '공개 전환', MADE_PRIVATE: '비공개 전환', REQUEST_REJECTED: '요청 반려', REQUEST_HELD: '요청 보류',
    MEMBER_RESTRICTED: '회원 이용 제한', MEMBER_UNRESTRICTED: '회원 제한 해제',
    NOTICE_CREATED: '공지 작성', NOTICE_UPDATED: '공지 수정', NOTICE_DELETED: '공지 삭제',
  };
  router.get('/admin/audit-logs', requireRole('ADMIN'), async (req, res) => {
    const { page, size, offset } = pageParams(req.query, { defaultSize: 50 });
    const where = ['1 = 1'];
    const params = [];
    const kinds = ['CENTER', 'CENTER_APPLICATION', 'PROGRAM', 'FACILITY', 'MEMBER', 'NOTICE'];
    const kind = String(req.query.kind || '').toUpperCase();
    if (kinds.includes(kind)) { where.push('l.kind = ?'); params.push(kind); }
    if (typeof req.query.targetId === 'string' && req.query.targetId) { where.push('l.target_id = ?'); params.push(req.query.targetId); }
    if (typeof req.query.actorId === 'string' && req.query.actorId) { where.push('l.actor_id = ?'); params.push(req.query.actorId); }
    const whereSql = where.join(' AND ');
    const [[{ total }]] = await db.query(`SELECT COUNT(*) AS total FROM approval_audit l WHERE ${whereSql}`, params);
    const [rows] = await db.query(
      `SELECT l.*, u.display_name AS actor_name FROM approval_audit l JOIN \`user\` u ON u.id = l.actor_id
        WHERE ${whereSql} ORDER BY l.occurred_at DESC, l.id LIMIT ? OFFSET ?`,
      [...params, size, offset],
    );
    res.json({
      items: rows.map(row => ({
        id: row.id, requestId: row.request_id, actorId: row.actor_id, actorName: row.actor_name,
        action: row.action, actionLabel: ACTION_LABEL[row.action] || row.action, kind: row.kind.toLowerCase(), targetId: row.target_id,
        reason: row.reason, at: toIso(row.occurred_at), previousState: row.previous_state, nextState: row.next_state,
      })),
      total, page, size,
    });
  });

  return router;
}
