import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { withTransaction } from '../db.js';
import { errors, HttpError } from '../errors.js';
import { requireRole } from '../auth/middleware.js';
import { pageParams, writeAudit } from '../audit.js';
import { attachImage, imageUrl } from './images.js';
import { toIso, likeTerm } from '../sql.js';

// 공지사항 (API-63 ~ 67)
//   누구나  GET    /notices          목록 (고정 먼저 → 최신순, ?category&search&page&size)
//           GET    /notices/:id      상세 (열 때마다 조회수 +1)
//   관리자  POST   /notices          작성
//           PATCH  /notices/:id      수정
//           DELETE /notices/:id      삭제 (행은 남기고 삭제 시각만 기록, 번호 재사용 안 함)
// 이미지: images: [{ id, alt }] (최대 5장, 순서대로 notice_image.position 1~5)

export const NOTICE_CATEGORIES = Object.freeze({ GENERAL: '일반 공지', IMPORTANT: '중요 공지', MAINTENANCE: '서비스 점검', EVENT: '이벤트·할인 혜택' });
const MAX_CONTENT = 20000;
const MAX_IMAGES = 5;

const NOTICE_SELECT = `
  SELECT n.*, u.display_name AS author_name
    FROM notice n
    JOIN \`user\` u ON u.id = n.author_id`;

// 프론트 noticeStoreCore 화면 모델과 같은 필드명
function toNoticeDto(row, images = []) {
  return {
    id: row.id,
    displayNumber: Number(row.display_number),
    title: row.title,
    content: row.content, // 일반 텍스트 (화면에서 HTML로 그리지 않음)
    category: row.category,
    categoryLabel: NOTICE_CATEGORIES[row.category],
    pinned: Boolean(row.pinned),
    author: row.author_name,
    views: Number(row.views),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    images: images.map(i => ({ id: i.image_id, url: imageUrl(i.image_id), name: i.original_name || '', alt: i.alt_text || i.original_name || '' })),
    version: row.version,
  };
}

// 작성·수정 입력 검사 (current 가 있으면 보내지 않은 항목은 기존 값)
function validateNotice(body, current = null) {
  const input = body && typeof body === 'object' ? body : {};
  const fieldErrors = {};
  const title = typeof input.title === 'string' ? input.title.trim() : input.title === undefined && current ? current.title : '';
  const content = typeof input.content === 'string' ? input.content.trim() : input.content === undefined && current ? current.content : '';
  const category = input.category === undefined ? (current?.category ?? 'GENERAL') : input.category;
  const pinned = input.pinned === undefined ? Boolean(current?.pinned) : input.pinned;
  if (!title) fieldErrors.title = '제목을 입력해 주세요.';
  else if (title.length > 255) fieldErrors.title = '제목은 255자 이하로 입력해 주세요.';
  if (!content) fieldErrors.content = '본문을 입력해 주세요.';
  else if (content.length > MAX_CONTENT) fieldErrors.content = `본문은 ${MAX_CONTENT}자 이하로 입력해 주세요.`;
  if (!NOTICE_CATEGORIES[category]) fieldErrors.category = '공지 분류를 선택해 주세요.';
  if (typeof pinned !== 'boolean') fieldErrors.pinned = '상단 고정 여부를 확인해 주세요.';
  return { values: { title, content, category, pinned }, errors: fieldErrors };
}

// 공지별 첨부 이미지 (여러 공지를 한 번에 조회 → N+1 방지)
async function imagesOf(connection, noticeIds) {
  const map = new Map(noticeIds.map(id => [id, []]));
  if (!noticeIds.length) return map;
  const [rows] = await connection.query(
    `SELECT ni.notice_id, ni.image_id, i.original_name, i.alt_text FROM notice_image ni JOIN image i ON i.id = ni.image_id
      WHERE ni.notice_id IN (?) AND i.deleted_at IS NULL ORDER BY ni.notice_id, ni.position`,
    [noticeIds],
  );
  for (const row of rows) map.get(row.notice_id).push(row);
  return map;
}

// 첨부 이미지 저장: 기존 연결을 지우고 보낸 순서대로 다시 연결
//   이미 이 공지에 붙어 있던 이미지는 그대로 허용, 새 이미지는 본인이 올린 것만
async function saveImages(connection, noticeId, images, userId) {
  if (!Array.isArray(images) || images.length > MAX_IMAGES) throw errors.validation({ images: `공지사항에는 이미지를 최대 ${MAX_IMAGES}장까지 첨부할 수 있습니다.` });
  const [current] = await connection.query('SELECT image_id FROM notice_image WHERE notice_id = ?', [noticeId]);
  const existing = new Set(current.map(row => row.image_id));
  const ids = [];
  for (const item of images) {
    const id = typeof item === 'string' ? item : item?.id;
    const checked = existing.has(id) ? id : await attachImage(connection, id, userId, 'images');
    if (!checked || ids.includes(checked)) throw errors.validation({ images: '첨부 이미지를 확인하지 못했습니다. 다시 선택해 주세요.' });
    ids.push(checked);
    if (typeof item?.alt === 'string' && item.alt.trim()) await connection.query('UPDATE image SET alt_text = ? WHERE id = ?', [item.alt.trim().slice(0, 500), checked]);
  }
  await connection.query('DELETE FROM notice_image WHERE notice_id = ?', [noticeId]);
  for (const [index, id] of ids.entries()) await connection.query('INSERT INTO notice_image (notice_id, image_id, position) VALUES (?, ?, ?)', [noticeId, id, index + 1]);
}

export function noticesRouter({ db }) {
  const router = Router();
  const loadNotice = async (connection, id) => {
    const [[row]] = await connection.query(`${NOTICE_SELECT} WHERE n.id = ? AND n.deleted_at IS NULL`, [id]);
    return row ? toNoticeDto(row, (await imagesOf(connection, [id])).get(id)) : null;
  };

  // ── 누구나: 목록 ──────────────────────────────────────────────────
  router.get('/notices', async (req, res) => {
    const { page, size, offset } = pageParams(req.query);
    const where = ['n.deleted_at IS NULL'];
    const params = [];
    if (NOTICE_CATEGORIES[req.query.category]) { where.push('n.category = ?'); params.push(req.query.category); }
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    if (search) { where.push('(n.title LIKE ? OR n.content LIKE ?)'); params.push(likeTerm(search), likeTerm(search)); }
    const whereSql = where.join(' AND ');
    const [[{ total }]] = await db.query(`SELECT COUNT(*) AS total FROM notice n WHERE ${whereSql}`, params);
    // 고정 공지 먼저 → 최신순 → 번호 큰 순 (프론트 refresh() 정렬과 같음)
    const [rows] = await db.query(
      `${NOTICE_SELECT} WHERE ${whereSql} ORDER BY n.pinned DESC, n.created_at DESC, n.display_number DESC LIMIT ? OFFSET ?`,
      [...params, size, offset],
    );
    const images = await imagesOf(db, rows.map(row => row.id));
    res.json({ items: rows.map(row => toNoticeDto(row, images.get(row.id))), total, page, size });
  });

  // ── 누구나: 상세 (조회수 +1) ──────────────────────────────────────
  router.get('/notices/:id', async (req, res) => {
    // views = views + 1 은 DB가 한 번에 처리하므로 여러 명이 동시에 열어도 빠짐없이 셈
    const [result] = await db.query('UPDATE notice SET views = views + 1, updated_at = updated_at WHERE id = ? AND deleted_at IS NULL', [req.params.id]);
    if (!result.affectedRows) throw errors.notFound('공지사항이 삭제되었거나 존재하지 않습니다.');
    res.json(await loadNotice(db, req.params.id));
  });

  // ── 관리자: 작성 ──────────────────────────────────────────────────
  router.post('/notices', requireRole('ADMIN'), async (req, res) => {
    const { values, errors: fieldErrors } = validateNotice(req.body);
    if (Object.keys(fieldErrors).length) throw errors.validation(fieldErrors);
    const id = randomUUID();
    await withTransaction(db, async connection => {
      // 번호(display_number)는 AUTO_INCREMENT 가 발급 → 삭제해도 재사용하지 않음
      await connection.query(
        'INSERT INTO notice (id, title, content, category, pinned, author_id) VALUES (?, ?, ?, ?, ?, ?)',
        [id, values.title, values.content, values.category, values.pinned, req.user.id],
      );
      if (req.body?.images !== undefined) await saveImages(connection, id, req.body.images, req.user.id);
      await writeAudit(connection, { actorId: req.user.id, action: 'NOTICE_CREATED', kind: 'NOTICE', targetId: id, reason: values.title, nextState: { category: values.category, pinned: values.pinned } });
    });
    res.status(201).json(await loadNotice(db, id));
  });

  // ── 관리자: 수정 ──────────────────────────────────────────────────
  router.patch('/notices/:id', requireRole('ADMIN'), async (req, res) => {
    await withTransaction(db, async connection => {
      const [[current]] = await connection.query('SELECT * FROM notice WHERE id = ? AND deleted_at IS NULL FOR UPDATE', [req.params.id]);
      if (!current) throw errors.notFound('공지사항이 삭제되었거나 존재하지 않습니다.');
      if (req.body?.version !== undefined && Number(req.body.version) !== current.version) throw new HttpError(409, 'STALE_VERSION', '다른 관리자가 먼저 수정했습니다. 새로고침 후 다시 시도해 주세요.');
      const { values, errors: fieldErrors } = validateNotice(req.body, { ...current, pinned: Boolean(current.pinned) });
      if (Object.keys(fieldErrors).length) throw errors.validation(fieldErrors);
      // images 를 보내면 첨부 이미지 교체 (보내지 않으면 그대로)
      if (req.body?.images !== undefined) await saveImages(connection, current.id, req.body.images, req.user.id);
      const changed = ['title', 'content', 'category', 'pinned'].filter(key => values[key] !== (key === 'pinned' ? Boolean(current.pinned) : current[key]));
      if (req.body?.images !== undefined) changed.push('images');
      if (!changed.length) return;
      await connection.query(
        'UPDATE notice SET title = ?, content = ?, category = ?, pinned = ?, version = version + 1 WHERE id = ?',
        [values.title, values.content, values.category, values.pinned, current.id],
      );
      await writeAudit(connection, {
        actorId: req.user.id, action: 'NOTICE_UPDATED', kind: 'NOTICE', targetId: current.id, reason: values.title,
        // 본문은 길 수 있어 "바뀌었는지"만 기록
        previousState: Object.fromEntries(changed.map(key => [key, key === 'content' ? '(이전 본문)' : key === 'images' ? '(이전 이미지)' : key === 'pinned' ? Boolean(current.pinned) : current[key]])),
        nextState: Object.fromEntries(changed.map(key => [key, key === 'content' ? '(새 본문)' : key === 'images' ? (req.body.images.length + '장') : values[key]])),
      });
    });
    res.json(await loadNotice(db, req.params.id));
  });

  // ── 관리자: 삭제 (소프트 삭제) ────────────────────────────────────
  router.delete('/notices/:id', requireRole('ADMIN'), async (req, res) => {
    await withTransaction(db, async connection => {
      const [[current]] = await connection.query('SELECT id, title FROM notice WHERE id = ? AND deleted_at IS NULL FOR UPDATE', [req.params.id]);
      if (!current) throw errors.notFound('이미 삭제된 공지사항입니다.');
      await connection.query('UPDATE notice SET deleted_at = NOW(3), version = version + 1 WHERE id = ?', [current.id]);
      await writeAudit(connection, { actorId: req.user.id, action: 'NOTICE_DELETED', kind: 'NOTICE', targetId: current.id, reason: current.title });
    });
    res.json({ id: req.params.id, deleted: true });
  });

  return router;
}
