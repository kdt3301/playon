import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { withTransaction } from '../db.js';
import { errors } from '../errors.js';
import { requireRole } from '../auth/middleware.js';
import { toIso } from '../sql.js';
import { assertManageableCenter, assertReadableCenter } from './centerSchedules.js';

// 센터 할인·혜택 API
//   공개/회원 GET    /centers/:centerId/discounts
//   운영자    POST   /centers/:centerId/discounts
//             POST   /centers/:centerId/discounts/bulk   (추후 AI URL 파싱 일괄 저장용)
//             PUT    /centers/:centerId/discounts/note   (추가 안내 문구 저장)
//             PATCH  /centers/:centerId/discounts/note
//             PUT    /centers/:centerId/discounts/:discountId
//             PATCH  /centers/:centerId/discounts/:discountId
//             DELETE /centers/:centerId/discounts/:discountId

const toDiscountDto = (row) => ({
  id: row.id,
  centerId: row.center_id,
  targetGroup: row.target_group,
  discountRate: row.discount_rate,
  requiredDocs: row.required_docs ?? '',
  isInstantDiscount: Boolean(row.is_instant_discount),
  details: row.details ?? '',
  displayOrder: Number(row.display_order ?? 0),
  createdAt: toIso(row.created_at),
  updatedAt: toIso(row.updated_at),
});

function parseInstantDiscount(value, fallback = false) {
  if (value === undefined) return fallback;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const normalized = value.trim().toUpperCase();
    if (['O', 'TRUE', 'Y', 'YES', '1', '가능'].includes(normalized)) return true;
    if (['-', 'X', 'FALSE', 'N', 'NO', '0', '불가', ''].includes(normalized)) return false;
  }
  return null;
}

function validateDiscountInput(body, { partial = false, existing = null } = {}) {
  const input = body && typeof body === 'object' ? body : {};
  const fieldErrors = {};

  const rawTarget = input.targetGroup ?? input.target_group;
  const targetGroup = rawTarget !== undefined
    ? (typeof rawTarget === 'string' ? rawTarget.trim() : '')
    : (partial && existing ? existing.target_group : '');

  const rawRate = input.discountRate ?? input.discount_rate;
  const discountRate = rawRate !== undefined
    ? (typeof rawRate === 'string' ? rawRate.trim() : '')
    : (partial && existing ? existing.discount_rate : '');

  const rawDocs = input.requiredDocs ?? input.required_docs;
  const requiredDocs = rawDocs !== undefined
    ? (typeof rawDocs === 'string' ? rawDocs.trim() : '')
    : (partial && existing ? (existing.required_docs ?? '') : '');

  const rawInstant = input.isInstantDiscount !== undefined ? input.isInstantDiscount : input.is_instant_discount;
  const isInstantDiscount = parseInstantDiscount(
    rawInstant,
    partial && existing ? Boolean(existing.is_instant_discount) : false,
  );

  let details = partial && existing ? (existing.details ?? null) : null;
  if (input.details !== undefined) {
    if (input.details === null) details = null;
    else if (typeof input.details === 'string') details = input.details.trim() || null;
    else fieldErrors.details = '세부내용은 문자열이어야 합니다.';
  }

  const rawOrder = input.displayOrder !== undefined ? input.displayOrder : input.display_order;
  let displayOrder = partial && existing ? Number(existing.display_order ?? 0) : null;
  if (rawOrder !== undefined && rawOrder !== null && rawOrder !== '') {
    const parsed = Number(rawOrder);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 100000) {
      fieldErrors.displayOrder = '표시 순서는 0 이상의 정수여야 합니다.';
    } else {
      displayOrder = parsed;
    }
  }

  if (!targetGroup) fieldErrors.targetGroup = '할인 대상자를 입력해 주세요.';
  else if (targetGroup.length > 150) fieldErrors.targetGroup = '대상자는 150자 이내로 입력해 주세요.';

  if (!discountRate) fieldErrors.discountRate = '감면율을 입력해 주세요.';
  else if (discountRate.length > 50) fieldErrors.discountRate = '감면율은 50자 이내로 입력해 주세요.';

  if (requiredDocs.length > 300) fieldErrors.requiredDocs = '필요서류는 300자 이내로 입력해 주세요.';
  if (isInstantDiscount === null) fieldErrors.isInstantDiscount = '즉시감면 가능 여부는 O/- 또는 true/false 형식이어야 합니다.';
  if (details && details.length > 2000) fieldErrors.details = '세부내용은 2000자 이내로 입력해 주세요.';

  if (Object.keys(fieldErrors).length) throw errors.validation(fieldErrors);
  return { targetGroup, discountRate, requiredDocs, isInstantDiscount, details, displayOrder };
}

function validateNote(rawNote) {
  if (rawNote === null || rawNote === undefined) return null;
  if (typeof rawNote !== 'string') throw errors.validation({ note: '추가 안내 문구는 문자열이어야 합니다.' });
  const trimmed = rawNote.trim();
  if (trimmed.length > 5000) throw errors.validation({ note: '추가 안내 문구는 5000자 이내로 입력해 주세요.' });
  return trimmed || null;
}

export function centerDiscountsRouter({ db }) {
  const router = Router();

  // ── 공개·회원: 할인·혜택 표 + 추가 안내 문구 조회 ────────────────
  router.get('/centers/:centerId/discounts', async (req, res) => {
    const { centerId } = req.params;
    await assertReadableCenter(db, req.user, centerId);

    const [[centerRow]] = await db.query(
      'SELECT discount_note FROM center WHERE id = ? AND deleted_at IS NULL',
      [centerId],
    );
    const [rows] = await db.query(
      `SELECT id, center_id, target_group, discount_rate, required_docs, is_instant_discount, details, display_order, created_at, updated_at
         FROM center_discounts
        WHERE center_id = ?
        ORDER BY display_order ASC, created_at ASC, id ASC`,
      [centerId],
    );
    res.json({
      centerId,
      items: rows.map(toDiscountDto),
      note: centerRow?.discount_note ?? '',
    });
  });

  // ── 운영자: 할인 항목 단건 추가 ───────────────────────────────────
  router.post('/centers/:centerId/discounts', requireRole('CENTER_OPERATOR', 'ADMIN'), async (req, res) => {
    const { centerId } = req.params;
    await assertManageableCenter(db, req.user, centerId);
    const values = validateDiscountInput(req.body);
    const id = `disc-${randomUUID()}`;

    let order = values.displayOrder;
    if (order === null) {
      const [[maxRow]] = await db.query(
        'SELECT COALESCE(MAX(display_order), 0) AS max_order FROM center_discounts WHERE center_id = ?',
        [centerId],
      );
      order = Number(maxRow?.max_order ?? 0) + 1;
    }

    await db.query(
      `INSERT INTO center_discounts
        (id, center_id, target_group, discount_rate, required_docs, is_instant_discount, details, display_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, centerId, values.targetGroup, values.discountRate, values.requiredDocs, values.isInstantDiscount, values.details, order],
    );
    const [[row]] = await db.query('SELECT * FROM center_discounts WHERE id = ?', [id]);
    res.status(201).json(toDiscountDto(row));
  });

  // ── 운영자: 추가 안내 문구 저장 (PUT / PATCH) ────────────────────
  async function saveDiscountNote(req, res) {
    const { centerId } = req.params;
    await assertManageableCenter(db, req.user, centerId);
    const note = validateNote(req.body?.note);

    await db.query('UPDATE center SET discount_note = ? WHERE id = ? AND deleted_at IS NULL', [note, centerId]);
    res.json({ centerId, note: note ?? '' });
  }
  router.put('/centers/:centerId/discounts/note', requireRole('CENTER_OPERATOR', 'ADMIN'), saveDiscountNote);
  router.patch('/centers/:centerId/discounts/note', requireRole('CENTER_OPERATOR', 'ADMIN'), saveDiscountNote);

  // ── 운영자: 할인 항목 다건 일괄 저장 (추후 AI URL 파싱 결과 저장용) ──
  router.post('/centers/:centerId/discounts/bulk', requireRole('CENTER_OPERATOR', 'ADMIN'), async (req, res) => {
    const { centerId } = req.params;
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : null;
    if (!rawItems) {
      throw errors.validation({ items: '할인 항목 배열(items)을 전달해 주세요.' });
    }
    if (rawItems.length > 200) {
      throw errors.validation({ items: '한 번에 최대 200건까지 일괄 저장할 수 있습니다.' });
    }
    const replaceAll = Boolean(req.body?.replaceAll);
    const hasNote = req.body && Object.prototype.hasOwnProperty.call(req.body, 'note');
    const note = hasNote ? validateNote(req.body.note) : undefined;

    if (!replaceAll && !rawItems.length && !hasNote) {
      throw errors.validation({ items: '저장할 할인 항목 또는 안내 문구를 전달해 주세요.' });
    }

    const validated = rawItems.map((item, idx) => {
      try {
        return validateDiscountInput(item);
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

    const result = await withTransaction(db, async (connection) => {
      await assertManageableCenter(connection, req.user, centerId);
      let baseOrder = 0;
      if (replaceAll) {
        await connection.query('DELETE FROM center_discounts WHERE center_id = ?', [centerId]);
      } else {
        const [[maxRow]] = await connection.query(
          'SELECT COALESCE(MAX(display_order), 0) AS max_order FROM center_discounts WHERE center_id = ?',
          [centerId],
        );
        baseOrder = Number(maxRow?.max_order ?? 0);
      }

      for (let i = 0; i < validated.length; i += 1) {
        const item = validated[i];
        const id = `disc-${randomUUID()}`;
        const order = item.displayOrder !== null ? item.displayOrder : baseOrder + i + 1;
        await connection.query(
          `INSERT INTO center_discounts
            (id, center_id, target_group, discount_rate, required_docs, is_instant_discount, details, display_order)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [id, centerId, item.targetGroup, item.discountRate, item.requiredDocs, item.isInstantDiscount, item.details, order],
        );
      }

      if (hasNote) {
        await connection.query('UPDATE center SET discount_note = ? WHERE id = ? AND deleted_at IS NULL', [note, centerId]);
      }

      const [[centerRow]] = await connection.query('SELECT discount_note FROM center WHERE id = ?', [centerId]);
      const [rows] = await connection.query(
        'SELECT * FROM center_discounts WHERE center_id = ? ORDER BY display_order ASC, created_at ASC, id ASC',
        [centerId],
      );
      return { items: rows.map(toDiscountDto), note: centerRow?.discount_note ?? '' };
    });

    res.status(201).json({
      centerId,
      count: result.items.length,
      items: result.items,
      note: result.note,
    });
  });

  // ── 운영자: 할인 항목 수정 (PUT / PATCH) ─────────────────────────
  async function updateDiscount(req, res) {
    const { centerId, discountId } = req.params;
    await assertManageableCenter(db, req.user, centerId);

    const [[existing]] = await db.query(
      'SELECT * FROM center_discounts WHERE id = ? AND center_id = ?',
      [discountId, centerId],
    );
    if (!existing) throw errors.notFound('할인 항목을 찾을 수 없습니다.');

    const values = validateDiscountInput(req.body, { partial: req.method === 'PATCH', existing });
    const order = values.displayOrder !== null ? values.displayOrder : Number(existing.display_order ?? 0);

    await db.query(
      `UPDATE center_discounts
          SET target_group = ?, discount_rate = ?, required_docs = ?, is_instant_discount = ?, details = ?, display_order = ?
        WHERE id = ? AND center_id = ?`,
      [values.targetGroup, values.discountRate, values.requiredDocs, values.isInstantDiscount, values.details, order, discountId, centerId],
    );
    const [[updated]] = await db.query('SELECT * FROM center_discounts WHERE id = ?', [discountId]);
    res.json(toDiscountDto(updated));
  }
  router.put('/centers/:centerId/discounts/:discountId', requireRole('CENTER_OPERATOR', 'ADMIN'), updateDiscount);
  router.patch('/centers/:centerId/discounts/:discountId', requireRole('CENTER_OPERATOR', 'ADMIN'), updateDiscount);

  // ── 운영자: 할인 항목 삭제 ────────────────────────────────────────
  router.delete('/centers/:centerId/discounts/:discountId', requireRole('CENTER_OPERATOR', 'ADMIN'), async (req, res) => {
    const { centerId, discountId } = req.params;
    await assertManageableCenter(db, req.user, centerId);

    const [result] = await db.query(
      'DELETE FROM center_discounts WHERE id = ? AND center_id = ?',
      [discountId, centerId],
    );
    if (!result.affectedRows) throw errors.notFound('할인 항목을 찾을 수 없습니다.');
    res.json({ deleted: true, id: discountId });
  });

  return router;
}
