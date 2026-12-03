import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { attachImage } from './images.js';
import { withTransaction } from '../db.js';
import { errors, HttpError } from '../errors.js';
import { requireRole } from '../auth/middleware.js';
import { pageParams, writeAudit } from '../audit.js';
import { requireReason } from '../centers/validation.js';
import { PROGRAM_SELECT, PUBLIC_PROGRAM_WHERE, programModel, toProgramDto } from '../programs/dto.js';
import { programChanges, validateProgram } from '../programs/rules.js';
import { likeTerm } from '../sql.js';

// 프로그램 (API-24 ~ 30)
//   공개    GET   /programs                         목록 (?search&sport&centerId&sort=popular|newest|deadline|fee)
//           GET   /programs/popular                 인기 TOP 3
//           GET   /programs/:id                     상세 (비공개·제한이면 404)
//   운영자  GET   /operator/centers                 내가 운영하는 센터 (프로그램 등록 시 선택용)
//           GET   /operator/programs                내 센터 프로그램 (비공개 포함)
//           POST  /programs                         등록 → 비공개(PRIVATE)로 저장, 관리자 승인 후 공개(4-6단계)
//           PATCH /programs/:id                     수정
//   관리자  GET   /admin/programs                   감독 목록
//           PATCH /admin/programs/:id/restriction   강제 제한 / 해제


const SORTS = {
  // 인기: 유효 신청 수 ↓ → 최근 신청 시각 ↓ → ID ↑ (프론트 comparePopular 과 같음)
  popular: 'applicant_count DESC, last_applied_at IS NULL, last_applied_at DESC, p.id ASC',
  newest: 'p.created_at DESC, p.id ASC',
  // 마감 임박: 아직 마감 전인 것 먼저, 마감이 빠른 순
  deadline: '(p.application_end < NOW(3)) ASC, p.application_end ASC, p.id ASC',
  fee: 'p.fee ASC, p.id ASC',
};

// 로그인한 운영자가 이 센터를 운영하는지 (ACTIVE 멤버십 + 승인·운영 중인 센터)
export async function operatedCenter(connection, userId, centerId, { lock = false } = {}) {
  const [[center]] = await connection.query(
    `SELECT c.*, (SELECT GROUP_CONCAT(cs.sport) FROM center_sport cs WHERE cs.center_id = c.id) AS sports
       FROM center c
       JOIN center_operator o ON o.center_id = c.id AND o.user_id = ? AND o.membership_status = 'ACTIVE'
      WHERE c.id = ? AND c.approval_status = 'APPROVED' AND c.operation_status = 'ACTIVE' AND c.deleted_at IS NULL
      ${lock ? 'FOR UPDATE' : ''}`,
    [userId, centerId],
  );
  return center || null;
}

async function loadProgram(db, id) {
  const [rows] = await db.query(`${PROGRAM_SELECT} WHERE p.id = ?`, [id]);
  return rows[0] || null;
}

export function programsRouter({ db }) {
  const router = Router();

  // ── 공개: 목록 ────────────────────────────────────────────────────
  router.get('/programs', async (req, res) => {
    const { page, size, offset } = pageParams(req.query);
    const sort = SORTS[req.query.sort] ? req.query.sort : 'popular';
    const registeredOnly = req.query.registeredOnly === 'true' || req.query.registeredOnly === '1';
    if (registeredOnly && !req.user) return res.json({ items: [], total: 0, page, size, sort });

    const where = [PUBLIC_PROGRAM_WHERE];
    const params = [];
    if (registeredOnly) {
      where.push('EXISTS (SELECT 1 FROM user_registered_center urc WHERE urc.user_id = ? AND urc.center_id = p.center_id)');
      params.push(req.user.id);
    }
    // 검색: 단어마다 "프로그램명 센터명 종목"에 포함 (띄어쓰기 없이 붙여 쓴 것도 찾음)
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    for (const term of search.split(/\s+/).filter(Boolean).slice(0, 5)) {
      where.push(`(CONCAT(p.name, ' ', c.name, ' ', p.sport) LIKE ? OR REPLACE(CONCAT(p.name, c.name, p.sport), ' ', '') LIKE ?)`);
      params.push(likeTerm(term), likeTerm(term));
    }
    if (typeof req.query.sport === 'string' && req.query.sport) { where.push('p.sport = ?'); params.push(req.query.sport); }
    if (typeof req.query.centerId === 'string' && req.query.centerId) { where.push('p.center_id = ?'); params.push(req.query.centerId); }

    const whereSql = where.join(' AND ');
    const [[{ total }]] = await db.query(`SELECT COUNT(*) AS total FROM program p JOIN center c ON c.id = p.center_id WHERE ${whereSql}`, params);
    const [rows] = await db.query(`${PROGRAM_SELECT} WHERE ${whereSql} ORDER BY ${SORTS[sort]} LIMIT ? OFFSET ?`, [...params, size, offset]);
    const now = new Date();
    res.json({ items: rows.map(row => toProgramDto(row, { now })), total, page, size, sort });
  });

  // ── 공개: 인기 TOP 3 ──────────────────────────────────────────────
  router.get('/programs/popular', async (req, res) => {
    const registeredOnly = req.query.registeredOnly === 'true' || req.query.registeredOnly === '1';
    if (registeredOnly && !req.user) return res.json({ items: [] });

    const where = [PUBLIC_PROGRAM_WHERE];
    const params = [];
    if (registeredOnly) {
      where.push('EXISTS (SELECT 1 FROM user_registered_center urc WHERE urc.user_id = ? AND urc.center_id = p.center_id)');
      params.push(req.user.id);
    }
    const [rows] = await db.query(`${PROGRAM_SELECT} WHERE ${where.join(' AND ')} ORDER BY ${SORTS.popular} LIMIT 3`, params);
    const now = new Date();
    res.json({ items: rows.map((row, index) => ({ ...toProgramDto(row, { now }), rank: index + 1 })) });
  });

  // ── 공개·운영자·관리자: 상세 ──────────────────────────────────────
  // 일반 이용자: 공개 프로그램만 조회 (비공개·제한 시 404)
  // 해당 센터 운영자 본인·관리자: 삭제되지 않은 비공개·제한 프로그램도 상세 조회 허용
  router.get('/programs/:id', async (req, res) => {
    const [publicRows] = await db.query(`${PROGRAM_SELECT} WHERE p.id = ? AND ${PUBLIC_PROGRAM_WHERE}`, [req.params.id]);
    if (publicRows.length) return res.json(toProgramDto(publicRows[0]));

    if (req.user?.role === 'ADMIN') {
      const [adminRows] = await db.query(`${PROGRAM_SELECT} WHERE p.id = ? AND p.deleted_at IS NULL`, [req.params.id]);
      if (adminRows.length) return res.json(toProgramDto(adminRows[0], { manager: true }));
    } else if (req.user?.role === 'CENTER_OPERATOR') {
      const [ownerRows] = await db.query(
        `${PROGRAM_SELECT}
          WHERE p.id = ? AND p.deleted_at IS NULL AND c.deleted_at IS NULL
            AND EXISTS (
              SELECT 1 FROM center_operator o
               WHERE o.center_id = p.center_id AND o.user_id = ? AND o.membership_status = 'ACTIVE'
            )`,
        [req.params.id, req.user.id],
      );
      if (ownerRows.length) return res.json(toProgramDto(ownerRows[0], { manager: true }));
    }

    throw errors.notFound('프로그램을 찾을 수 없습니다.');
  });

  // ── 운영자: 내가 운영하는 센터 ────────────────────────────────────
  router.get('/operator/centers', requireRole('CENTER_OPERATOR'), async (req, res) => {
    const [rows] = await db.query(
      `SELECT c.id, c.name, c.address, c.detail_address, c.website_url, c.description, c.facilities_info,
              c.operating_hours, c.weekday_hours, c.weekend_hours, c.holidays,
              c.approval_status, c.operation_status, c.business_status,
              (SELECT GROUP_CONCAT(cs.sport ORDER BY cs.sport) FROM center_sport cs WHERE cs.center_id = c.id) AS sports
         FROM center c
         JOIN center_operator o ON o.center_id = c.id AND o.user_id = ? AND o.membership_status = 'ACTIVE'
        WHERE c.deleted_at IS NULL
        ORDER BY c.name`,
      [req.user.id],
    );
    res.json({
      items: rows.map(r => ({
        id: r.id,
        name: r.name,
        address: r.address,
        detailAddress: r.detail_address || '',
        websiteUrl: r.website_url || null,
        description: r.description || '',
        facilities: r.facilities_info || '',
        operatingHours: r.operating_hours || '',
        weekdayHours: r.weekday_hours || '',
        weekendHours: r.weekend_hours || '',
        holidays: r.holidays || '',
        sports: r.sports ? r.sports.split(',') : [],
        approvalStatus: r.approval_status,
        operationStatus: r.operation_status,
        businessStatus: r.business_status,
        canManage: r.approval_status === 'APPROVED' && r.operation_status === 'ACTIVE',
      })),
    });
  });

  // ── 운영자: 내 센터 프로그램 (비공개 포함) ────────────────────────
  router.get('/operator/programs', requireRole('CENTER_OPERATOR'), async (req, res) => {
    const where = ['p.deleted_at IS NULL', "EXISTS (SELECT 1 FROM center_operator o JOIN center oc ON oc.id = o.center_id AND oc.deleted_at IS NULL WHERE o.center_id = p.center_id AND o.user_id = ? AND o.membership_status = 'ACTIVE')"];
    const params = [req.user.id];
    if (typeof req.query.centerId === 'string' && req.query.centerId) { where.push('p.center_id = ?'); params.push(req.query.centerId); }
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    if (search) { where.push('p.name LIKE ?'); params.push(likeTerm(search)); }
    const [rows] = await db.query(`${PROGRAM_SELECT} WHERE ${where.join(' AND ')} ORDER BY p.created_at DESC`, params);
    const now = new Date();
    res.json({ items: rows.map(row => toProgramDto(row, { now, manager: true })), total: rows.length });
  });

  // ── 운영자: 등록 (공개 여부 직접 제어 가능, 미지정 시 PRIVATE) ────
  router.post('/programs', requireRole('CENTER_OPERATOR'), async (req, res) => {
    const centerId = typeof req.body?.centerId === 'string' ? req.body.centerId : '';
    if (!centerId) throw errors.validation({ centerId: '운영 센터를 선택해 주세요.' });
    const { values, errors: fieldErrors } = validateProgram(req.body);
    if (Object.keys(fieldErrors).length) throw errors.validation(fieldErrors);
    const initialVisibility = req.body?.visibility === 'PUBLIC' || req.body?.public === true ? 'PUBLIC' : 'PRIVATE';

    const id = randomUUID();
    await withTransaction(db, async connection => {
      const center = await operatedCenter(connection, req.user.id, centerId);
      if (!center) throw errors.forbidden('본인이 운영하는 승인된 센터에만 프로그램을 등록할 수 있습니다.');
      if (!center.sports?.split(',').includes(values.sport)) throw errors.validation({ sport: '해당 센터의 운영 종목을 선택해 주세요.' });
      const imageId = await attachImage(connection, req.body?.imageId, req.user.id, 'image');
      await connection.query(
        `INSERT INTO program (id, center_id, name, sport, description, fee, start_date, end_date, start_time, end_time, capacity,
                              application_start, application_end, application_type, visibility, recruitment_control, created_by, updated_by, image_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, centerId, values.name, values.sport, values.description, values.fee, values.startDate, values.endDate,
          values.startTime, values.endTime, values.capacity, values.applicationStartAt, values.applicationEndAt,
          values.applicationType.toUpperCase(), initialVisibility, values.managementStatus, req.user.id, req.user.id, imageId],
      );
      for (const day of values.weekdays) await connection.query('INSERT INTO program_weekday (program_id, weekday) VALUES (?, ?)', [id, day]);
    });
    res.status(201).json(toProgramDto(await loadProgram(db, id), { manager: true }));
  });

  // ── 운영자: 프로그램 활성화(공개) / 비활성화(비공개) 즉시 전환 ───
  router.patch('/programs/:id/visibility', requireRole('CENTER_OPERATOR'), async (req, res) => {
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
      const [[program]] = await connection.query('SELECT * FROM program WHERE id = ? AND deleted_at IS NULL FOR UPDATE', [req.params.id]);
      if (!program) throw errors.notFound('프로그램을 찾을 수 없습니다.');
      if (!(await operatedCenter(connection, req.user.id, program.center_id))) {
        throw errors.forbidden('본인 센터의 프로그램만 상태를 변경할 수 있습니다.');
      }
      if (program.restricted && desiredPublic) {
        throw new HttpError(409, 'CONFLICT', '관리자가 강제 제한한 프로그램은 운영자가 활성화할 수 없습니다.');
      }
      if (program.visibility === nextVisibility) return;
      await connection.query(
        'UPDATE program SET visibility = ?, updated_by = ?, version = version + 1 WHERE id = ?',
        [nextVisibility, req.user.id, program.id],
      );
      await writeAudit(connection, {
        actorId: req.user.id,
        action: desiredPublic ? 'PROGRAM_ACTIVATED' : 'PROGRAM_DEACTIVATED',
        kind: 'PROGRAM',
        targetId: program.id,
        reason: desiredPublic ? '운영자 직접 활성화(공개)' : '운영자 직접 비활성화(비공개)',
        previousState: { visibility: program.visibility },
        nextState: { visibility: nextVisibility },
      });
    });
    res.json(toProgramDto(await loadProgram(db, req.params.id), { manager: true }));
  });

  // ── 운영자: 수정 ──────────────────────────────────────────────────
  router.patch('/programs/:id', requireRole('CENTER_OPERATOR'), async (req, res) => {
    await withTransaction(db, async connection => {
      // 프로그램 행을 잠가 수정 중에 신청 인원이 바뀌지 않도록 (4-3 수강 신청도 같은 행을 잠금)
      const [[locked]] = await connection.query('SELECT id FROM program WHERE id = ? AND deleted_at IS NULL FOR UPDATE', [req.params.id]);
      if (!locked) throw errors.notFound('수정할 프로그램을 찾을 수 없습니다.');
      const row = await loadProgram(connection, req.params.id);
      const current = programModel(row);
      if (!(await operatedCenter(connection, req.user.id, current.centerId))) throw errors.forbidden('본인 센터의 프로그램만 수정할 수 있습니다.');
      if (req.body?.version !== undefined && Number(req.body.version) !== current.version) throw new HttpError(409, 'STALE_VERSION', '다른 곳에서 먼저 수정했습니다. 새로고침 후 다시 시도해 주세요.');
      if (req.body?.centerId !== undefined && req.body.centerId !== current.centerId) throw errors.validation({ centerId: '기존 프로그램의 운영 센터는 변경할 수 없습니다.' });

      const { values, errors: fieldErrors } = validateProgram(req.body, current);
      if (Object.keys(fieldErrors).length) throw errors.validation(fieldErrors);
      const center = await operatedCenter(connection, req.user.id, current.centerId);
      if (!center.sports?.split(',').includes(values.sport)) throw errors.validation({ sport: '해당 센터의 운영 종목을 선택해 주세요.' });

      const applicants = current.applicantCount;
      if (values.capacity < applicants) throw errors.validation({ capacity: `모집 정원을 현재 신청 인원(${applicants}명)보다 줄일 수 없습니다.` });
      if (values.applicationType !== current.applicationType) {
        const [[{ activeConsultations }]] = await connection.query(
          "SELECT COUNT(*) AS activeConsultations FROM consultation WHERE program_id = ? AND status IN ('RECEIVED', 'IN_PROGRESS', 'COMPLETED')",
          [current.id],
        );
        if (applicants || activeConsultations) throw new HttpError(409, 'CONFLICT', '유효 수강 신청 또는 진행 중 상담이 있어 신청 방식을 변경할 수 없습니다.');
      }
      // 이미지: 보내지 않으면 그대로, null 이면 제거, 새 ID면 본인이 올린 이미지인지 확인
      const imageId = req.body?.imageId === undefined || req.body.imageId === current.imageId ? current.imageId : await attachImage(connection, req.body.imageId, req.user.id, 'image');
      // 신청자가 있는데 일정·정원·수강료를 바꾸면 변경 내용을 확인했다는 표시(changeAcknowledged)가 필요
      const changes = programChanges(current, values);
      if (applicants && changes.length && req.body?.changeAcknowledged !== true) {
        throw new HttpError(409, 'CHANGE_CONFIRMATION_REQUIRED', '신청자가 있는 프로그램입니다. 변경 전후 내용을 확인해 주세요.',
          Object.fromEntries(changes.map(c => [c.field, `${c.label}: ${c.before} → ${c.after}`])));
      }

      const nextVisibility = req.body?.visibility === 'PUBLIC' || req.body?.visibility === 'PRIVATE'
        ? req.body.visibility
        : current.visibility;
      if (current.restricted && nextVisibility === 'PUBLIC') {
        throw new HttpError(409, 'CONFLICT', '관리자가 강제 제한한 프로그램은 활성화할 수 없습니다.');
      }
      await connection.query(
        `UPDATE program
            SET name = ?, sport = ?, description = ?, fee = ?, start_date = ?, end_date = ?, start_time = ?, end_time = ?,
                capacity = ?, application_start = ?, application_end = ?, application_type = ?, visibility = ?, recruitment_control = ?,
                image_id = ?, updated_by = ?, version = version + 1
          WHERE id = ?`,
        [values.name, values.sport, values.description, values.fee, values.startDate, values.endDate, values.startTime, values.endTime,
          values.capacity, values.applicationStartAt, values.applicationEndAt, values.applicationType.toUpperCase(), nextVisibility, values.managementStatus,
          imageId, req.user.id, current.id],
      );
      if (changes.some(c => c.field === 'weekdays')) {
        await connection.query('DELETE FROM program_weekday WHERE program_id = ?', [current.id]);
        for (const day of values.weekdays) await connection.query('INSERT INTO program_weekday (program_id, weekday) VALUES (?, ?)', [current.id, day]);
      }
      if (changes.length) {
        await writeAudit(connection, {
          actorId: req.user.id, action: 'PROGRAM_UPDATED', kind: 'PROGRAM', targetId: current.id,
          reason: changes.map(c => c.label).join(', ') + ' 변경',
          previousState: Object.fromEntries(changes.map(c => [c.field, c.before])),
          nextState: Object.fromEntries(changes.map(c => [c.field, c.after])),
        });
      }
    });
    res.json(toProgramDto(await loadProgram(db, req.params.id), { manager: true }));
  });

  // ── 관리자: 감독 목록 (신청자 연락처는 포함하지 않음) ─────────────
  router.get('/admin/programs', requireRole('ADMIN'), async (req, res) => {
    const { page, size, offset } = pageParams(req.query, { defaultSize: 50 });
    const where = ['p.deleted_at IS NULL'];
    const params = [];
    if (typeof req.query.centerId === 'string' && req.query.centerId) { where.push('p.center_id = ?'); params.push(req.query.centerId); }
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    if (search) { where.push('(p.name LIKE ? OR c.name LIKE ?)'); params.push(likeTerm(search), likeTerm(search)); }
    const whereSql = where.join(' AND ');
    const [[{ total }]] = await db.query(`SELECT COUNT(*) AS total FROM program p JOIN center c ON c.id = p.center_id WHERE ${whereSql}`, params);
    const [rows] = await db.query(`${PROGRAM_SELECT} WHERE ${whereSql} ORDER BY p.created_at DESC LIMIT ? OFFSET ?`, [...params, size, offset]);
    const now = new Date();
    res.json({ items: rows.map(row => toProgramDto(row, { now, manager: true })), total, page, size });
  });

  // ── 관리자: 강제 제한 / 해제 (사유 필수, 감사 로그) ───────────────
  // 제한: 공개 목록에서 즉시 숨김 / 해제: 제한 전 공개 상태로 복원 (비공개였으면 비공개 그대로 → 승인 절차를 건너뛰지 않음)
  router.patch('/admin/programs/:id/restriction', requireRole('ADMIN'), async (req, res) => {
    const restricted = req.body?.restricted;
    if (typeof restricted !== 'boolean') throw errors.validation({ restricted: '제한(true) 또는 해제(false)를 선택해 주세요.' });
    const checked = requireReason(req.body?.reason);
    if (checked.error) throw errors.validation({ reason: checked.error });
    await withTransaction(db, async connection => {
      const [[program]] = await connection.query('SELECT * FROM program WHERE id = ? AND deleted_at IS NULL FOR UPDATE', [req.params.id]);
      if (!program) throw errors.notFound('조치할 프로그램을 찾을 수 없습니다.');
      if (Boolean(program.restricted) === restricted) throw new HttpError(409, 'CONFLICT', restricted ? '이미 제한된 프로그램입니다.' : '제한된 프로그램이 아닙니다.');
      if (restricted) {
        await connection.query('UPDATE program SET restricted = TRUE, restricted_reason = ?, restricted_at = NOW(3), restricted_by = ?, version = version + 1 WHERE id = ?', [checked.value, req.user.id, program.id]);
      } else {
        await connection.query("UPDATE program SET restricted = FALSE, restricted_reason = NULL, restricted_at = NULL, restricted_by = NULL, version = version + 1 WHERE id = ?", [program.id]);
      }
      await writeAudit(connection, {
        actorId: req.user.id, action: restricted ? 'FORCE_RESTRICTED' : 'RESTRICTION_LIFTED', kind: 'PROGRAM', targetId: program.id, reason: checked.value,
        previousState: { restricted: Boolean(program.restricted), visibility: program.visibility },
        nextState: { restricted, visibility: program.visibility }, // 해제하면 제한 전 공개 상태 그대로 (승인 없이 공개되지 않음)
      });
    });
    res.json(toProgramDto(await loadProgram(db, req.params.id), { manager: true }));
  });

  return router;
}
