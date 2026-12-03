import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { withTransaction } from '../db.js';
import { errors, HttpError } from '../errors.js';
import { requireRole } from '../auth/middleware.js';
import { pageParams } from '../audit.js';
import { toIso, likeTerm } from '../sql.js';

// 고객센터 문의 (inquiry 테이블, 2026-11-20)
//   회원·운영자  POST   /inquiries           문의 작성
//               GET    /me/inquiries        내 문의 목록 (답변 포함)
//               GET    /inquiries/:id       상세 (본인 또는 관리자)
//               PATCH  /inquiries/:id       수정 (답변 전까지만)
//               DELETE /inquiries/:id       삭제 (답변 전까지만, 소프트 삭제)
//   관리자      GET    /admin/inquiries     전체 목록 (?status&category&search)
//               POST   /admin/inquiries/:id/answer  답변 등록·수정 { answer }
// 사용자 결정: 로그인한 사용자만 작성 · 본인 문의만 조회 · 답변 전까지만 수정·삭제 · 유형 4가지

export const CATEGORY_LABEL = { RESERVATION: '예약·수강', CENTER: '센터 등록·운영', ACCOUNT: '계정', OTHER: '기타' };
const STATUS_LABEL = { WAITING: '답변 대기', ANSWERED: '답변 완료' };
const text = value => (typeof value === 'string' ? value.trim() : '');

const SELECT = `SELECT q.*, u.display_name AS author_name, u.role AS author_role, a.display_name AS answerer_name
                  FROM inquiry q
                  JOIN \`user\` u ON u.id = q.user_id
                  LEFT JOIN \`user\` a ON a.id = q.answered_by`;

function toInquiryDto(row, { admin = false } = {}) {
  const dto = {
    id: row.id,
    category: row.category,
    categoryLabel: CATEGORY_LABEL[row.category],
    title: row.title,
    content: row.content,
    status: row.status,
    statusLabel: STATUS_LABEL[row.status],
    answer: row.answer,
    answeredAt: toIso(row.answered_at),
    answererName: row.answerer_name || null,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    canEdit: row.status === 'WAITING', // 답변 전까지만 수정·삭제
    version: row.version,
  };
  if (admin) Object.assign(dto, { authorId: row.user_id, authorName: row.author_name, authorRole: row.author_role });
  return dto;
}

// 작성·수정 입력 검사 (수정은 보낸 항목만 바꿈)
function validateInquiry(body, current = null) {
  const input = body && typeof body === 'object' ? body : {};
  const values = {
    category: input.category !== undefined ? input.category : current?.category,
    title: input.title !== undefined ? text(input.title) : current?.title,
    content: input.content !== undefined ? text(input.content) : current?.content,
  };
  const fieldErrors = {};
  if (!CATEGORY_LABEL[values.category]) fieldErrors.category = '문의 유형을 선택해 주세요.';
  if (!values.title) fieldErrors.title = '제목을 입력해 주세요.';
  else if (values.title.length > 150) fieldErrors.title = '제목은 150자 이내로 입력해 주세요.';
  if (!values.content) fieldErrors.content = '문의 내용을 입력해 주세요.';
  else if (values.content.length > 5000) fieldErrors.content = '문의 내용은 5000자 이내로 입력해 주세요.';
  return { values, fieldErrors };
}

export function inquiriesRouter({ db }) {
  const router = Router();
  const load = async (connection, id) => (await connection.query(`${SELECT} WHERE q.id = ? AND q.deleted_at IS NULL`, [id]))[0][0] || null;

  // 본인 문의를 잠그고 가져옴 (수정·삭제 공통). 답변이 달렸으면 막음
  async function lockOwnWaiting(connection, id, userId) {
    const [[row]] = await connection.query('SELECT * FROM inquiry WHERE id = ? AND deleted_at IS NULL FOR UPDATE', [id]);
    if (!row || row.user_id !== userId) throw errors.notFound('문의를 찾을 수 없습니다.');
    if (row.status !== 'WAITING') throw new HttpError(409, 'ALREADY_ANSWERED', '답변이 등록된 문의는 수정하거나 삭제할 수 없습니다.');
    return row;
  }

  router.post('/inquiries', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    const { values, fieldErrors } = validateInquiry(req.body);
    if (Object.keys(fieldErrors).length) throw errors.validation(fieldErrors);
    const id = randomUUID();
    await db.query('INSERT INTO inquiry (id, user_id, category, title, content) VALUES (?, ?, ?, ?, ?)', [id, req.user.id, values.category, values.title, values.content]);
    res.status(201).json(toInquiryDto(await load(db, id)));
  });

  router.get('/me/inquiries', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    const [rows] = await db.query(`${SELECT} WHERE q.user_id = ? AND q.deleted_at IS NULL ORDER BY q.created_at DESC`, [req.user.id]);
    res.json({ items: rows.map(row => toInquiryDto(row)), total: rows.length });
  });

  router.get('/inquiries/:id', requireRole('USER', 'CENTER_OPERATOR', 'ADMIN'), async (req, res) => {
    const row = await load(db, req.params.id);
    const admin = req.user.role === 'ADMIN';
    // 다른 사람 문의는 있는지조차 알리지 않음 (404)
    if (!row || (!admin && row.user_id !== req.user.id)) throw errors.notFound('문의를 찾을 수 없습니다.');
    res.json(toInquiryDto(row, { admin }));
  });

  router.patch('/inquiries/:id', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    await withTransaction(db, async connection => {
      const current = await lockOwnWaiting(connection, req.params.id, req.user.id);
      if (req.body?.version !== undefined && Number(req.body.version) !== current.version) throw new HttpError(409, 'STALE_VERSION', '다른 곳에서 먼저 수정했습니다. 새로고침 후 다시 시도해 주세요.');
      const { values, fieldErrors } = validateInquiry(req.body, current);
      if (Object.keys(fieldErrors).length) throw errors.validation(fieldErrors);
      await connection.query('UPDATE inquiry SET category = ?, title = ?, content = ?, version = version + 1 WHERE id = ?', [values.category, values.title, values.content, current.id]);
    });
    res.json(toInquiryDto(await load(db, req.params.id)));
  });

  router.delete('/inquiries/:id', requireRole('USER', 'CENTER_OPERATOR'), async (req, res) => {
    await withTransaction(db, async connection => {
      const current = await lockOwnWaiting(connection, req.params.id, req.user.id);
      await connection.query('UPDATE inquiry SET deleted_at = NOW(3), version = version + 1 WHERE id = ?', [current.id]);
    });
    res.json({ id: req.params.id, deleted: true });
  });

  router.get('/admin/inquiries', requireRole('ADMIN'), async (req, res) => {
    const { page, size, offset } = pageParams(req.query, { defaultSize: 50 });
    const where = ['q.deleted_at IS NULL'];
    const params = [];
    if (STATUS_LABEL[req.query.status]) { where.push('q.status = ?'); params.push(req.query.status); }
    if (CATEGORY_LABEL[req.query.category]) { where.push('q.category = ?'); params.push(req.query.category); }
    const search = text(req.query.search);
    if (search) { where.push('(q.title LIKE ? OR q.content LIKE ? OR u.display_name LIKE ?)'); params.push(likeTerm(search), likeTerm(search), likeTerm(search)); }
    const whereSql = where.join(' AND ');
    const [[{ total }]] = await db.query(`SELECT COUNT(*) AS total FROM inquiry q JOIN \`user\` u ON u.id = q.user_id WHERE ${whereSql}`, params);
    // 답변 대기 먼저 → 오래된 순 (먼저 온 문의부터 처리)
    const [rows] = await db.query(`${SELECT} WHERE ${whereSql} ORDER BY q.status = 'ANSWERED', q.created_at ASC LIMIT ? OFFSET ?`, [...params, size, offset]);
    res.json({ items: rows.map(row => toInquiryDto(row, { admin: true })), total, page, size });
  });

  router.post('/admin/inquiries/:id/answer', requireRole('ADMIN'), async (req, res) => {
    const answer = text(req.body?.answer);
    if (!answer) throw errors.validation({ answer: '답변 내용을 입력해 주세요.' });
    if (answer.length > 5000) throw errors.validation({ answer: '답변은 5000자 이내로 입력해 주세요.' });
    await withTransaction(db, async connection => {
      // 작성자의 수정·삭제와 동시에 일어나지 않도록 잠금
      const [[row]] = await connection.query('SELECT id FROM inquiry WHERE id = ? AND deleted_at IS NULL FOR UPDATE', [req.params.id]);
      if (!row) throw errors.notFound('문의가 삭제되었거나 존재하지 않습니다.');
      await connection.query(
        "UPDATE inquiry SET status = 'ANSWERED', answer = ?, answered_by = ?, answered_at = NOW(3), version = version + 1 WHERE id = ?",
        [answer, req.user.id, row.id],
      );
    });
    res.json(toInquiryDto(await load(db, req.params.id), { admin: true }));
  });

  return router;
}
