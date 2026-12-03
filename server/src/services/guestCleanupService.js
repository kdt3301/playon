import { unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withTransaction } from '../db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_UPLOADS_DIR = path.resolve(__dirname, '../../uploads');

function placeholders(list) {
  return list.map(() => '?').join(', ');
}

// storage_key / public_url 중 로컬 /uploads/ 파일을 가리키는 경우 안전한 절대 경로를 추출합니다.
function resolveUploadFilePath(candidate, uploadsDir = DEFAULT_UPLOADS_DIR) {
  if (typeof candidate !== 'string' || !candidate.trim()) return null;
  const trimmed = candidate.trim().split('?')[0];
  let rel = null;
  if (trimmed.startsWith('/uploads/')) rel = trimmed.slice('/uploads/'.length);
  else if (trimmed.startsWith('uploads/')) rel = trimmed.slice('uploads/'.length);
  if (!rel) return null;
  const resolvedBase = path.resolve(uploadsDir);
  const resolvedTarget = path.resolve(resolvedBase, rel);
  if (!resolvedTarget.startsWith(`${resolvedBase}${path.sep}`)) return null;
  return resolvedTarget;
}

// 임시 게스트 계정 1건과 해당 게스트가 생성·등록한 모든 연관 데이터를 FK 순서에 맞춰 트랜잭션 삭제합니다.
// 일반 회원/운영자/관리자(is_guest = FALSE)는 절대 삭제하지 않습니다.
export async function cleanupGuestUser(db, userId, { uploadsDir = DEFAULT_UPLOADS_DIR } = {}) {
  if (!userId || typeof userId !== 'string') return { deleted: false, reason: 'invalid_user_id' };

  let diskFilesToRemove = [];
  let deleted = false;

  await withTransaction(db, async conn => {
    const [[user]] = await conn.query(
      'SELECT id, is_guest FROM `user` WHERE id = ? FOR UPDATE',
      [userId],
    );
    if (!user || !user.is_guest) return;

    // 1. 게스트가 생성·소유한 센터 ID 수집
    const [centerRows] = await conn.query(
      `SELECT id FROM center WHERE created_by = ?
       UNION
       SELECT center_id AS id FROM center_operator WHERE user_id = ?
       UNION
       SELECT approved_center_id AS id FROM center_application WHERE owner_id = ? AND approved_center_id IS NOT NULL`,
      [userId, userId, userId],
    );
    const centerIds = centerRows.map(r => r.id).filter(Boolean);

    // 2. 해당 센터 또는 게스트가 생성한 프로그램 / 시설 / 상담 ID 수집
    let programIds = [];
    let facilityIds = [];
    if (centerIds.length) {
      const ph = placeholders(centerIds);
      const [pRows] = await conn.query(
        `SELECT id FROM program WHERE center_id IN (${ph}) OR created_by = ?`,
        [...centerIds, userId],
      );
      programIds = pRows.map(r => r.id);
      const [fRows] = await conn.query(
        `SELECT id FROM facility WHERE center_id IN (${ph}) OR created_by = ?`,
        [...centerIds, userId],
      );
      facilityIds = fRows.map(r => r.id);
    } else {
      const [pRows] = await conn.query('SELECT id FROM program WHERE created_by = ?', [userId]);
      programIds = pRows.map(r => r.id);
      const [fRows] = await conn.query('SELECT id FROM facility WHERE created_by = ?', [userId]);
      facilityIds = fRows.map(r => r.id);
    }

    const consultWhere = ['user_id = ?'];
    const consultParams = [userId];
    if (centerIds.length) {
      consultWhere.push(`center_id IN (${placeholders(centerIds)})`);
      consultParams.push(...centerIds);
    }
    if (programIds.length) {
      consultWhere.push(`program_id IN (${placeholders(programIds)})`);
      consultParams.push(...programIds);
    }
    const [cRows] = await conn.query(
      `SELECT id FROM consultation WHERE ${consultWhere.join(' OR ')}`,
      consultParams,
    );
    const consultationIds = cRows.map(r => r.id);

    // 3. 상담 이력 -> 상담 -> 수강 신청 -> 프로그램 요일/본체 순서로 삭제
    if (consultationIds.length) {
      await conn.query(
        `DELETE FROM consultation_history WHERE consultation_id IN (${placeholders(consultationIds)}) OR changed_by = ?`,
        [...consultationIds, userId],
      );
      await conn.query(
        `DELETE FROM consultation WHERE id IN (${placeholders(consultationIds)})`,
        consultationIds,
      );
    } else {
      await conn.query('DELETE FROM consultation_history WHERE changed_by = ?', [userId]);
    }

    if (programIds.length) {
      await conn.query(
        `DELETE FROM program_application WHERE user_id = ? OR program_id IN (${placeholders(programIds)})`,
        [userId, ...programIds],
      );
      await conn.query(
        `DELETE FROM program_weekday WHERE program_id IN (${placeholders(programIds)})`,
        programIds,
      );
    } else {
      await conn.query('DELETE FROM program_application WHERE user_id = ?', [userId]);
    }
    await conn.query('UPDATE program_application SET cancelled_by = NULL WHERE cancelled_by = ?', [userId]);

    // 4. 시설 예약 / 차단 시간 / 요일 / 본체 삭제
    if (facilityIds.length) {
      await conn.query(
        `DELETE FROM facility_reservation WHERE user_id = ? OR facility_id IN (${placeholders(facilityIds)})`,
        [userId, ...facilityIds],
      );
      await conn.query(
        `DELETE FROM facility_blocked_time WHERE created_by = ? OR facility_id IN (${placeholders(facilityIds)})`,
        [userId, ...facilityIds],
      );
      await conn.query(
        `DELETE FROM facility_weekday WHERE facility_id IN (${placeholders(facilityIds)})`,
        facilityIds,
      );
    } else {
      await conn.query('DELETE FROM facility_reservation WHERE user_id = ?', [userId]);
      await conn.query('DELETE FROM facility_blocked_time WHERE created_by = ?', [userId]);
    }
    await conn.query('UPDATE facility_reservation SET cancelled_by = NULL WHERE cancelled_by = ?', [userId]);
    await conn.query('UPDATE facility_blocked_time SET deleted_by = NULL WHERE deleted_by = ?', [userId]);

    // 5. 승인 감사 로그 / 승인 요청 삭제
    const reqWhere = ['requester_id = ?'];
    const reqParams = [userId];
    if (centerIds.length) {
      reqWhere.push(`center_id IN (${placeholders(centerIds)})`);
      reqParams.push(...centerIds);
    }
    const [arRows] = await conn.query(
      `SELECT id FROM approval_request WHERE ${reqWhere.join(' OR ')}`,
      reqParams,
    );
    const approvalRequestIds = arRows.map(r => r.id);
    if (approvalRequestIds.length) {
      await conn.query(
        `DELETE FROM approval_audit WHERE actor_id = ? OR request_id IN (${placeholders(approvalRequestIds)})`,
        [userId, ...approvalRequestIds],
      );
      await conn.query(
        `DELETE FROM approval_request WHERE id IN (${placeholders(approvalRequestIds)})`,
        approvalRequestIds,
      );
    } else {
      await conn.query('DELETE FROM approval_audit WHERE actor_id = ?', [userId]);
    }
    await conn.query('UPDATE approval_request SET reviewer_id = NULL WHERE reviewer_id = ?', [userId]);

    // 6. 프로그램 / 시설 본체 삭제 (FK 해제 후)
    if (programIds.length) {
      await conn.query(`DELETE FROM program WHERE id IN (${placeholders(programIds)})`, programIds);
    }
    if (facilityIds.length) {
      await conn.query(`DELETE FROM facility WHERE id IN (${placeholders(facilityIds)})`, facilityIds);
    }

    // 7. 게스트 이용 등록 센터(user_registered_center), 센터 신청, 센터 운영자, 센터 하위/본체 삭제
    if (centerIds.length) {
      const ph = placeholders(centerIds);
      await conn.query(`DELETE FROM center_schedules WHERE center_id IN (${ph})`, centerIds);
      await conn.query(`DELETE FROM center_discounts WHERE center_id IN (${ph})`, centerIds);
      await conn.query(`DELETE FROM center_sport WHERE center_id IN (${ph})`, centerIds);
      await conn.query(`DELETE FROM user_registered_center WHERE user_id = ? OR center_id IN (${ph})`, [userId, ...centerIds]);
      await conn.query(`DELETE FROM center_operator WHERE user_id = ? OR center_id IN (${ph})`, [userId, ...centerIds]);
      await conn.query(`DELETE FROM center_application WHERE owner_id = ? OR approved_center_id IN (${ph})`, [userId, ...centerIds]);
      await conn.query(`DELETE FROM center WHERE id IN (${ph})`, centerIds);
    } else {
      await conn.query('DELETE FROM user_registered_center WHERE user_id = ?', [userId]);
      await conn.query('DELETE FROM center_operator WHERE user_id = ?', [userId]);
      await conn.query('DELETE FROM center_application WHERE owner_id = ?', [userId]);
    }

    // 8. 공지·문의·약관·소셜·재설정 토큰·세션 정리
    const [noticeRows] = await conn.query('SELECT id FROM notice WHERE author_id = ?', [userId]);
    const noticeIds = noticeRows.map(r => r.id);
    if (noticeIds.length) {
      await conn.query(`DELETE FROM notice_image WHERE notice_id IN (${placeholders(noticeIds)})`, noticeIds);
      await conn.query(`DELETE FROM notice WHERE id IN (${placeholders(noticeIds)})`, noticeIds);
    }
    await conn.query('DELETE FROM inquiry WHERE user_id = ?', [userId]);
    await conn.query('DELETE FROM user_consent WHERE user_id = ?', [userId]);
    await conn.query('DELETE FROM user_social_account WHERE user_id = ?', [userId]);
    await conn.query('DELETE FROM password_reset_token WHERE user_id = ?', [userId]);
    await conn.query('DELETE FROM auth_session WHERE user_id = ?', [userId]);

    // 9. 게스트가 업로드한 이미지 메타/바이너리 삭제 + 디스크 파일 경로 수집
    const [imageRows] = await conn.query(
      'SELECT id, storage_key, public_url FROM image WHERE uploaded_by = ?',
      [userId],
    );
    if (imageRows.length) {
      const imageIds = imageRows.map(r => r.id);
      const ph = placeholders(imageIds);
      await conn.query(`DELETE FROM notice_image WHERE image_id IN (${ph})`, imageIds);
      await conn.query(`DELETE FROM image_data WHERE image_id IN (${ph})`, imageIds);
      await conn.query(`DELETE FROM image WHERE id IN (${ph})`, imageIds);
      diskFilesToRemove = imageRows
        .flatMap(r => [resolveUploadFilePath(r.storage_key, uploadsDir), resolveUploadFilePath(r.public_url, uploadsDir)])
        .filter(Boolean);
    }

    // 10. 자기참조 등 nullable FK 정리 후 임시 게스트 회원 최종 삭제
    await conn.query('UPDATE `user` SET restricted_by = NULL WHERE restricted_by = ?', [userId]);
    const [delRes] = await conn.query('DELETE FROM `user` WHERE id = ? AND is_guest = TRUE', [userId]);
    deleted = delRes.affectedRows > 0;
  });

  // DB 커밋 완료 후 로컬 /uploads/ 디스크 파일 정리
  const removedFiles = [];
  for (const filePath of [...new Set(diskFilesToRemove)]) {
    try {
      await unlink(filePath);
      removedFiles.push(filePath);
    } catch (err) {
      if (err?.code !== 'ENOENT') {
        console.error('[게스트 정리] 업로드 파일 삭제 실패:', filePath, err.message);
      }
    }
  }

  return { deleted, removedFiles };
}

// 생성된 지 maxAgeMinutes(기본 60분)가 지난 임시 게스트 계정과 연관 데이터를 일괄 정리합니다.
export async function cleanupExpiredGuestUsers(db, { maxAgeMinutes = 60, uploadsDir = DEFAULT_UPLOADS_DIR } = {}) {
  const safeMinutes = Math.max(1, Number(maxAgeMinutes) || 60);
  const [rows] = await db.query(
    'SELECT id FROM `user` WHERE is_guest = TRUE AND joined_at < NOW(3) - INTERVAL ? MINUTE ORDER BY joined_at ASC LIMIT 200',
    [safeMinutes],
  );
  let cleanedCount = 0;
  for (const row of rows) {
    try {
      const result = await cleanupGuestUser(db, row.id, { uploadsDir });
      if (result.deleted) cleanedCount += 1;
    } catch (error) {
      console.error(`[게스트 자동 정리] userId=${row.id} 삭제 실패:`, error.message);
    }
  }
  return { scanned: rows.length, cleaned: cleanedCount };
}

// 백엔드 서버 기동 시 주기적으로(기본 15분마다) 1시간 경과 임시 게스트 계정을 자동 정리합니다.
export function startGuestCleanupScheduler(db, { intervalMinutes = 15, maxAgeMinutes = 60, uploadsDir = DEFAULT_UPLOADS_DIR } = {}) {
  const intervalMs = Math.max(1, Number(intervalMinutes) || 15) * 60 * 1000;
  let running = false;

  const runOnce = async () => {
    if (running) return;
    running = true;
    try {
      const { cleaned } = await cleanupExpiredGuestUsers(db, { maxAgeMinutes, uploadsDir });
      if (cleaned > 0) {
        console.log(`[게스트 자동 정리] 만료된 임시 게스트 계정 ${cleaned}건과 연관 데이터를 삭제했습니다.`);
      }
    } catch (error) {
      console.error('[게스트 자동 정리] 주기 실행 오류:', error.message);
    } finally {
      running = false;
    }
  };

  // 서버 기동 직후 잔여 만료 게스트 1회 정리 + 이후 주기적 실행
  void runOnce();
  const timer = setInterval(() => { void runOnce(); }, intervalMs);
  if (typeof timer.unref === 'function') timer.unref();

  return {
    stop() {
      clearInterval(timer);
    },
    runOnce,
  };
}
