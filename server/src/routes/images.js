import { randomUUID } from 'node:crypto';
import express, { Router } from 'express';
import { withTransaction } from '../db.js';
import { errors, HttpError } from '../errors.js';
import { requireAuth } from '../auth/middleware.js';

// 이미지 (API-68 ~ 69)
//   로그인 사용자  POST /images       업로드 (본문 = 파일 그대로, JPG·PNG·WebP, 5MB 이하) → { id, url }
//   누구나         GET  /images/:id   이미지 보기 (<img src> 에 그대로 사용)
//   올린 사람      DELETE /images/:id 아직 어디에도 연결되지 않은 이미지 삭제 (저장 실패 시 정리용)
// 업로드한 이미지는 센터 등록 신청·프로그램·시설·공지에 imageId 로 연결합니다. (attachImage 참고)
// 저장 위치: RDS 의 image(정보) + image_data(파일 내용) 테이블

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const EXTENSIONS = { 'image/jpeg': /\.jpe?g$/i, 'image/png': /\.png$/i, 'image/webp': /\.webp$/i };

// 파일 앞부분(매직 넘버)으로 실제 형식 확인: 확장자만 바꾼 다른 파일을 막음
function sniff(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

export const imageUrl = id => (id ? `/api/v1/images/${encodeURIComponent(id)}` : null);

// 화면에서 고른 이미지를 대상(프로그램·시설 등)에 연결하기 전 확인: 있는 이미지이고 본인이 올린 것인지
// 결과: 이미지 ID (없으면 null). 잘못된 ID면 400 (fieldErrors[field])
export async function attachImage(connection, imageId, userId, field = 'imageId') {
  if (imageId === null || imageId === undefined || imageId === '') return null;
  if (typeof imageId !== 'string') throw errors.validation({ [field]: '이미지를 다시 선택해 주세요.' });
  const [[image]] = await connection.query('SELECT id, uploaded_by FROM image WHERE id = ? AND deleted_at IS NULL', [imageId]);
  if (!image || image.uploaded_by !== userId) throw errors.validation({ [field]: '업로드한 이미지를 찾을 수 없습니다. 다시 선택해 주세요.' });
  return image.id;
}

export function imagesRouter({ db }) {
  const router = Router();
  // 이 경로에서만 파일 본문을 받음 (다른 API는 JSON 1MB 제한 그대로)
  const rawImage = express.raw({ type: Object.keys(EXTENSIONS), limit: MAX_IMAGE_BYTES });

  // ── 업로드 ────────────────────────────────────────────────────────
  // 프론트 예: fetch('/api/v1/images', { method: 'POST', credentials: 'include',
  //              headers: { 'Content-Type': file.type, 'X-File-Name': encodeURIComponent(file.name) }, body: file })
  router.post('/images', requireAuth, rawImage, async (req, res) => {
    const mimeType = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    // 헤더 값은 encodeURIComponent 로 보냄. 잘못 인코딩된 값은 오류(500) 대신 빈 값으로 처리
    const header = key => { try { return decodeURIComponent(String(req.headers[key] || '')).trim(); } catch { return ''; } };
    const name = header('x-file-name').slice(0, 255);
    const alt = header('x-alt-text').slice(0, 500);

    if (!EXTENSIONS[mimeType] || !Buffer.isBuffer(req.body)) throw errors.validation({ image: 'JPG, PNG, WebP 이미지만 사용할 수 있습니다.' });
    if (!req.body.length) throw errors.validation({ image: '이미지는 5MB 이하의 비어 있지 않은 파일이어야 합니다.' });
    if (name && !EXTENSIONS[mimeType].test(name)) throw errors.validation({ image: '파일 확장자와 이미지 형식이 맞지 않습니다.' });
    if (sniff(req.body) !== mimeType) throw errors.validation({ image: '이미지 파일이 아니거나 형식이 맞지 않습니다.' });

    const id = randomUUID();
    await withTransaction(db, async connection => {
      await connection.query(
        'INSERT INTO image (id, storage_key, public_url, original_name, mime_type, byte_size, uploaded_by, alt_text) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [id, `db/${id}`, imageUrl(id), name || null, mimeType, req.body.length, req.user.id, alt || null],
      );
      await connection.query('INSERT INTO image_data (image_id, data) VALUES (?, ?)', [id, req.body]);
    });
    res.status(201).json({ id, url: imageUrl(id), name, mimeType, byteSize: req.body.length, alt });
  });

  // ── 업로드 취소 ───────────────────────────────────────────────────
  // 화면은 이미지를 먼저 올린 뒤 저장합니다. 저장이 거부되면(검증 오류·중복 신청 등) 방금 올린 이미지를 지워
  // 어디에도 연결되지 않은 이미지가 쌓이지 않게 합니다. 본인이 올렸고 아직 어디에도 연결되지 않은 이미지만 삭제 가능.
  router.delete('/images/:id', requireAuth, async (req, res) => {
    await withTransaction(db, async connection => {
      const [[image]] = await connection.query('SELECT id, uploaded_by FROM image WHERE id = ? FOR UPDATE', [req.params.id]);
      if (!image || image.uploaded_by !== req.user.id) throw errors.notFound('이미지를 찾을 수 없습니다.');
      const [[{ used }]] = await connection.query(
        `SELECT (EXISTS (SELECT 1 FROM center WHERE representative_image_id = ? OR static_map_image_id = ?)
              OR EXISTS (SELECT 1 FROM center_application WHERE representative_image_id = ? OR static_map_image_id = ?)
              OR EXISTS (SELECT 1 FROM program WHERE image_id = ?)
              OR EXISTS (SELECT 1 FROM facility WHERE image_id = ?)
              OR EXISTS (SELECT 1 FROM notice_image WHERE image_id = ?)) AS used`,
        Array(7).fill(image.id),
      );
      if (used) throw new HttpError(409, 'IMAGE_IN_USE', '이미 연결된 이미지는 삭제할 수 없습니다.');
      await connection.query('DELETE FROM image_data WHERE image_id = ?', [image.id]);
      await connection.query('DELETE FROM image WHERE id = ?', [image.id]);
    });
    res.json({ id: req.params.id, deleted: true });
  });

  // ── 보기 ──────────────────────────────────────────────────────────
  router.get('/images/:id', async (req, res) => {
    const [[row]] = await db.query(
      'SELECT i.mime_type, d.data FROM image i JOIN image_data d ON d.image_id = i.id WHERE i.id = ? AND i.deleted_at IS NULL',
      [req.params.id],
    );
    if (!row) throw errors.notFound('이미지를 찾을 수 없습니다.');
    res.set({
      'Content-Type': row.mime_type,
      'Cache-Control': 'public, max-age=86400, immutable', // 같은 ID의 내용은 바뀌지 않음
      'Cross-Origin-Resource-Policy': 'cross-origin', // 프론트(다른 포트)의 <img> 에서 불러올 수 있게
    });
    res.send(row.data);
  });

  return router;
}
