import { randomUUID } from 'node:crypto';

// 관리자·운영 조치 감사 로그 (approval_audit). 추가만 하고 수정·삭제하지 않습니다.
// kind: CENTER | CENTER_APPLICATION | PROGRAM | FACILITY | MEMBER | NOTICE
export async function writeAudit(connection, { requestId = null, actorId, action, kind, targetId, reason, previousState = null, nextState = null }) {
  await connection.execute(
    `INSERT INTO approval_audit (id, request_id, actor_id, action, kind, target_id, reason, previous_state, next_state)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [randomUUID(), requestId, actorId, action, kind, targetId, reason,
      previousState ? JSON.stringify(previousState) : null, nextState ? JSON.stringify(nextState) : null],
  );
}

// 목록 API 공통 페이지 처리: ?page=1&size=20 (size 최대 100)
export function pageParams(query, { defaultSize = 20, maxSize = 100 } = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const size = Math.min(maxSize, Math.max(1, Number.parseInt(query.size, 10) || defaultSize));
  return { page, size, offset: (page - 1) * size };
}
