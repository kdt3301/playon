import { programSessions, scheduleText } from './rules.js';
import { toIso } from '../sql.js';

// 수강 신청 조회 SQL: 신청 + 프로그램 + 센터 + 수업 요일 (+ 회원 이름·전화번호는 운영자용에서만 사용)
export const ENROLLMENT_SELECT = `
  SELECT a.*,
         p.name AS program_name, p.center_id, p.start_date, p.end_date, p.start_time, p.end_time,
         c.name AS center_name,
         (SELECT GROUP_CONCAT(w.weekday ORDER BY w.weekday) FROM program_weekday w WHERE w.program_id = p.id) AS weekdays,
         u.display_name AS member_name, u.phone AS member_phone
    FROM program_application a
    JOIN program p ON p.id = a.program_id
    JOIN center c ON c.id = p.center_id
    JOIN \`user\` u ON u.id = a.user_id`;


// 표시 상태와 취소 가능 여부 (정책: 첫 수업 시작 전까지만 취소 가능)
//   CANCELLED → 취소 완료
//   APPLIED   → 첫 수업 시작 전: 신청 완료 / 운영 종료 후: 수강 종료 / 그 사이: 수강 중
export function enrollmentStatus(row, now = new Date()) {
  const program = {
    startDate: row.start_date, endDate: row.end_date,
    weekdays: row.weekdays ? String(row.weekdays).split(',').map(Number) : [],
    startTime: String(row.start_time).slice(0, 5), endTime: String(row.end_time).slice(0, 5),
  };
  const sessions = programSessions(program, now);
  if (row.enrollment_status === 'CANCELLED') return { program, sessions, status: '취소 완료', canCancel: false, cancelReason: '이미 취소된 신청입니다.' };
  const firstStart = sessions.firstSessionDate ? new Date(`${sessions.firstSessionDate}T${program.startTime}:00+09:00`) : null;
  const lastEnd = new Date(`${program.endDate}T${program.endTime}:00+09:00`);
  if (now > lastEnd) return { program, sessions, status: '수강 종료', canCancel: false, cancelReason: '운영이 끝난 프로그램은 취소할 수 없습니다.' };
  if (firstStart && now >= firstStart) return { program, sessions, status: '수강 중', canCancel: false, cancelReason: '첫 수업이 시작된 뒤에는 취소할 수 없습니다.' };
  return { program, sessions, status: '신청 완료', canCancel: true, cancelReason: '' };
}

// API 응답 (PLAYON_API_SPEC.md API-31 + 프론트 마이페이지 화면 모델)
export function toEnrollmentDto(row, { now = new Date(), withMember = false } = {}) {
  const { program, sessions, status, canCancel, cancelReason } = enrollmentStatus(row, now);
  const dto = {
    id: row.id,
    programId: row.program_id,
    memberId: row.user_id,
    programName: row.program_name,
    centerId: row.center_id,
    centerName: row.center_name,
    displayNumber: row.display_number,
    status,
    enrollmentStatus: row.enrollment_status,
    appliedAt: toIso(row.applied_at),
    cancelledAt: toIso(row.cancelled_at),
    updatedAt: toIso(row.updated_at),
    fee: row.fee_snapshot === null ? null : Number(row.fee_snapshot), // 신청 당시 수강료
    date: sessions.firstSessionDate || '일정 확인 중', // 프론트 호환: 실제 첫 수업일
    time: `${program.startTime} ~ ${program.endTime}`,
    firstSessionDate: sessions.firstSessionDate,
    nextSessionDate: sessions.nextSessionDate,
    startDate: program.startDate,
    endDate: program.endDate,
    schedule: scheduleText(program),
    canCancel,
    cancelReason,
    kind: '수강',
    version: row.version,
  };
  if (withMember) dto.member = { displayName: row.member_name, phone: row.member_phone };
  return dto;
}
