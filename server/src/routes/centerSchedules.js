import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { withTransaction } from '../db.js';
import { errors } from '../errors.js';
import { requireRole } from '../auth/middleware.js';
import { koreaToday, validDate } from '../programs/rules.js';
import { operatedCenter } from './programs.js';
import { toIso } from '../sql.js';

// 센터 월간 공식 일정 API
//   공개/회원 GET    /centers/:centerId/schedules?year=YYYY&month=MM
//   운영자    POST   /centers/:centerId/schedules
//             POST   /centers/:centerId/schedules/bulk   (추후 AI 이미지 추출 일괄 저장용)
//             PUT    /centers/:centerId/schedules/:scheduleId
//             PATCH  /centers/:centerId/schedules/:scheduleId
//             DELETE /centers/:centerId/schedules/:scheduleId

export const SCHEDULE_TYPES = Object.freeze(['HOLIDAY', 'EXISTING_REG', 'NEW_REG', 'LOTTERY', 'EVENT']);

const toScheduleDto = (row) => ({
  id: row.id,
  centerId: row.center_id,
  title: row.title,
  scheduleType: row.schedule_type,
  startDate: row.start_date,
  endDate: row.end_date,
  memo: row.memo ?? '',
  createdAt: toIso(row.created_at),
  updatedAt: toIso(row.updated_at),
});

function parseYearMonth(query) {
  const today = koreaToday(); // YYYY-MM-DD
  const rawYear = query.year ?? today.slice(0, 4);
  const rawMonth = query.month ?? today.slice(5, 7);
  const year = Number(rawYear);
  const month = Number(rawMonth);
  const fieldErrors = {};
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    fieldErrors.year = '연도는 2000~2100 사이의 정수여야 합니다.';
  }
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    fieldErrors.month = '월은 1~12 사이의 정수여야 합니다.';
  }
  if (Object.keys(fieldErrors).length) throw errors.validation(fieldErrors);
  const mm = String(month).padStart(2, '0');
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    year,
    month,
    monthStart: `${year}-${mm}-01`,
    monthEnd: `${year}-${mm}-${String(lastDay).padStart(2, '0')}`,
  };
}

function validateScheduleInput(body, { partial = false, existing = null } = {}) {
  const input = body && typeof body === 'object' ? body : {};
  const fieldErrors = {};

  const title = input.title !== undefined
    ? (typeof input.title === 'string' ? input.title.trim() : '')
    : (partial && existing ? existing.title : '');
  const scheduleType = input.scheduleType !== undefined
    ? (typeof input.scheduleType === 'string' ? input.scheduleType.trim().toUpperCase() : '')
    : (input.schedule_type !== undefined
      ? (typeof input.schedule_type === 'string' ? input.schedule_type.trim().toUpperCase() : '')
      : (partial && existing ? existing.schedule_type : ''));
  const startDate = input.startDate !== undefined
    ? (typeof input.startDate === 'string' ? input.startDate.trim() : '')
    : (input.start_date !== undefined
      ? (typeof input.start_date === 'string' ? input.start_date.trim() : '')
      : (partial && existing ? existing.start_date : ''));
  const rawEndDate = input.endDate !== undefined
    ? input.endDate
    : (input.end_date !== undefined ? input.end_date : (partial && existing ? existing.end_date : startDate));
  const endDate = typeof rawEndDate === 'string' && rawEndDate.trim() ? rawEndDate.trim() : startDate;

  let memo = partial && existing ? (existing.memo ?? null) : null;
  if (input.memo !== undefined) {
    if (input.memo === null) memo = null;
    else if (typeof input.memo === 'string') memo = input.memo.trim() || null;
    else fieldErrors.memo = '메모는 문자열이어야 합니다.';
  }

  if (!title) fieldErrors.title = '일정 제목을 입력해 주세요.';
  else if (title.length > 150) fieldErrors.title = '일정 제목은 150자 이내로 입력해 주세요.';

  if (!SCHEDULE_TYPES.includes(scheduleType)) {
    fieldErrors.scheduleType = '유효한 일정 유형(HOLIDAY, EXISTING_REG, NEW_REG, LOTTERY, EVENT)을 선택해 주세요.';
  }
  if (!validDate(startDate)) fieldErrors.startDate = '시작일을 YYYY-MM-DD 형식으로 입력해 주세요.';
  if (!validDate(endDate)) fieldErrors.endDate = '종료일을 YYYY-MM-DD 형식으로 입력해 주세요.';
  if (validDate(startDate) && validDate(endDate) && startDate > endDate) {
    fieldErrors.endDate = '종료일은 시작일과 같거나 이후여야 합니다.';
  }
  if (memo && memo.length > 2000) fieldErrors.memo = '메모는 2000자 이내로 입력해 주세요.';

  if (Object.keys(fieldErrors).length) throw errors.validation(fieldErrors);
  return { title, scheduleType, startDate, endDate, memo };
}

export async function assertReadableCenter(db, user, centerId) {
  const [[center]] = await db.query(
    'SELECT id, approval_status, operation_status, deleted_at FROM center WHERE id = ? AND deleted_at IS NULL',
    [centerId],
  );
  if (!center) throw errors.notFound('센터를 찾을 수 없습니다.');
  if (center.approval_status === 'APPROVED' && center.operation_status === 'ACTIVE') return center;
  if (user?.role === 'ADMIN') return center;
  if (user?.role === 'CENTER_OPERATOR') {
    const [[owner]] = await db.query(
      "SELECT id FROM center_operator WHERE center_id = ? AND user_id = ? AND membership_status = 'ACTIVE'",
      [centerId, user.id],
    );
    if (owner) return center;
  }
  throw errors.notFound('센터를 찾을 수 없습니다.');
}

export async function assertManageableCenter(connection, user, centerId) {
  if (user.role === 'ADMIN') {
    const [[center]] = await connection.query(
      'SELECT id FROM center WHERE id = ? AND deleted_at IS NULL',
      [centerId],
    );
    if (!center) throw errors.notFound('센터를 찾을 수 없습니다.');
    return center;
  }
  const owned = await operatedCenter(connection, user.id, centerId);
  if (!owned) throw errors.forbidden('본인이 운영하는 승인된 센터만 관리할 수 있습니다.');
  return owned;
}

export function centerSchedulesRouter({ db }) {
  const router = Router();

  // ── 공개·회원: 월간 센터 일정 조회 ────────────────────────────────
  router.get('/centers/:centerId/schedules', async (req, res) => {
    const { centerId } = req.params;
    await assertReadableCenter(db, req.user, centerId);
    const { year, month, monthStart, monthEnd } = parseYearMonth(req.query);

    const [rows] = await db.query(
      `SELECT id, center_id, title, schedule_type, start_date, end_date, memo, created_at, updated_at
         FROM center_schedules
        WHERE center_id = ?
          AND start_date <= ?
          AND end_date >= ?
        ORDER BY start_date ASC, end_date ASC, FIELD(schedule_type, 'HOLIDAY', 'EXISTING_REG', 'NEW_REG', 'LOTTERY', 'EVENT'), id ASC`,
      [centerId, monthEnd, monthStart],
    );
    res.json({
      centerId,
      year,
      month,
      items: rows.map(toScheduleDto),
    });
  });

  // ── 운영자: 일정 단건 등록 ────────────────────────────────────────
  router.post('/centers/:centerId/schedules', requireRole('CENTER_OPERATOR', 'ADMIN'), async (req, res) => {
    const { centerId } = req.params;
    await assertManageableCenter(db, req.user, centerId);
    const values = validateScheduleInput(req.body);
    const id = `sch-${randomUUID()}`;

    await db.query(
      `INSERT INTO center_schedules (id, center_id, title, schedule_type, start_date, end_date, memo)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, centerId, values.title, values.scheduleType, values.startDate, values.endDate, values.memo],
    );
    const [[row]] = await db.query('SELECT * FROM center_schedules WHERE id = ?', [id]);
    res.status(201).json(toScheduleDto(row));
  });

  // ── 운영자: 일정 다건 일괄 등록 (추후 AI 이미지 파싱 결과 일괄 저장용) ──
  router.post('/centers/:centerId/schedules/bulk', requireRole('CENTER_OPERATOR', 'ADMIN'), async (req, res) => {
    const { centerId } = req.params;
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : null;
    if (!rawItems || !rawItems.length) {
      throw errors.validation({ items: '등록할 일정 항목을 1건 이상 전달해 주세요.' });
    }
    if (rawItems.length > 200) {
      throw errors.validation({ items: '한 번에 최대 200건까지 일괄 등록할 수 있습니다.' });
    }

    const validated = rawItems.map((item, idx) => {
      try {
        return validateScheduleInput(item);
      } catch (err) {
        if (err.fieldErrors) {
          const prefixed = Object.fromEntries(
            Object.entries(err.fieldErrors).map(([k, v]) => [`items.${idx}.${k}`, v]),
          );
          throw errors.validation(prefixed);
        }
        throw err;
      }
    });

    const replaceMonth = req.body?.replaceMonth && typeof req.body.replaceMonth === 'object'
      ? parseYearMonth(req.body.replaceMonth)
      : null;

    const createdRows = await withTransaction(db, async (connection) => {
      await assertManageableCenter(connection, req.user, centerId);
      if (replaceMonth) {
        await connection.query(
          `DELETE FROM center_schedules
            WHERE center_id = ? AND start_date <= ? AND end_date >= ?`,
          [centerId, replaceMonth.monthEnd, replaceMonth.monthStart],
        );
      }
      const ids = [];
      for (const item of validated) {
        const id = `sch-${randomUUID()}`;
        ids.push(id);
        await connection.query(
          `INSERT INTO center_schedules (id, center_id, title, schedule_type, start_date, end_date, memo)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [id, centerId, item.title, item.scheduleType, item.startDate, item.endDate, item.memo],
        );
      }
      const [rows] = await connection.query(
        `SELECT * FROM center_schedules WHERE id IN (${ids.map(() => '?').join(',')}) ORDER BY start_date ASC, end_date ASC, id ASC`,
        ids,
      );
      return rows;
    });

    res.status(201).json({
      centerId,
      count: createdRows.length,
      items: createdRows.map(toScheduleDto),
    });
  });

  // ── 운영자: 일정 수정 (PUT / PATCH 모두 지원) ─────────────────────
  async function updateSchedule(req, res) {
    const { centerId, scheduleId } = req.params;
    await assertManageableCenter(db, req.user, centerId);

    const [[existing]] = await db.query(
      'SELECT * FROM center_schedules WHERE id = ? AND center_id = ?',
      [scheduleId, centerId],
    );
    if (!existing) throw errors.notFound('일정을 찾을 수 없습니다.');

    const values = validateScheduleInput(req.body, { partial: req.method === 'PATCH', existing });
    await db.query(
      `UPDATE center_schedules
          SET title = ?, schedule_type = ?, start_date = ?, end_date = ?, memo = ?
        WHERE id = ? AND center_id = ?`,
      [values.title, values.scheduleType, values.startDate, values.endDate, values.memo, scheduleId, centerId],
    );
    const [[updated]] = await db.query('SELECT * FROM center_schedules WHERE id = ?', [scheduleId]);
    res.json(toScheduleDto(updated));
  }
  router.put('/centers/:centerId/schedules/:scheduleId', requireRole('CENTER_OPERATOR', 'ADMIN'), updateSchedule);
  router.patch('/centers/:centerId/schedules/:scheduleId', requireRole('CENTER_OPERATOR', 'ADMIN'), updateSchedule);

  // ── 운영자: 일정 삭제 ─────────────────────────────────────────────
  router.delete('/centers/:centerId/schedules/:scheduleId', requireRole('CENTER_OPERATOR', 'ADMIN'), async (req, res) => {
    const { centerId, scheduleId } = req.params;
    await assertManageableCenter(db, req.user, centerId);

    const [result] = await db.query(
      'DELETE FROM center_schedules WHERE id = ? AND center_id = ?',
      [scheduleId, centerId],
    );
    if (!result.affectedRows) throw errors.notFound('일정을 찾을 수 없습니다.');
    res.json({ deleted: true, id: scheduleId });
  });

  return router;
}
