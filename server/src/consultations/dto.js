import { METHOD_LABEL, STATUS_LABEL, memberActions } from './rules.js';
import { koreaToday } from '../programs/rules.js';
import { toIso } from '../sql.js';

// 상담 조회 SQL: 상담 + 프로그램 + 센터 + 회원 이름
export const CONSULTATION_SELECT = `
  SELECT s.*, p.name AS program_name, c.name AS center_name, u.display_name AS member_name
    FROM consultation s
    JOIN program p ON p.id = s.program_id
    JOIN center c ON c.id = s.center_id
    JOIN \`user\` u ON u.id = s.user_id`;


// 회원용 응답: 운영자 메모·처리 기록은 빼고 보냄 (프론트 memberView 와 같음)
// 운영자용(operator: true): 메모·회원 이름·상태 기록(history) 포함
export function toConsultationDto(row, { operator = false, history = [] } = {}) {
  const createdAt = toIso(row.created_at);
  const dto = {
    id: row.id,
    programId: row.program_id,
    programName: row.program_name,
    centerId: row.center_id,
    centerName: row.center_name,
    memberId: row.user_id,
    displayNumber: row.display_number,
    contact: row.contact,
    consultationMethod: METHOD_LABEL[row.method],
    method: row.method,
    preferredContactTime: row.preferred_contact_time || '',
    message: row.message || '',
    status: STATUS_LABEL[row.status],
    statusCode: row.status,
    consentedAt: toIso(row.consented_at),
    createdAt,
    updatedAt: toIso(row.updated_at),
    cancelledAt: toIso(row.cancelled_at),
    confirmedApplicationId: row.confirmed_application_id,
    ...memberActions(row.status),
    // 나의 예약 현황 목록용 (프론트 getMyReservations 와 같은 값)
    kind: '상담',
    date: row.created_at ? koreaToday(new Date(row.created_at)) : '일정 확인 중',
    time: row.preferred_contact_time || '시간대 미지정',
    version: row.version,
  };
  if (operator) {
    Object.assign(dto, {
      memberName: row.member_name,
      memo: row.memo || '',
      history: history.map(h => ({ status: STATUS_LABEL[h.status], statusCode: h.status, at: toIso(h.changed_at) })),
    });
  }
  return dto;
}
