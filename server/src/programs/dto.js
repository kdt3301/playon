import { imageUrl } from '../routes/images.js';
import { applicationStatus, scheduleText, toKoreaMinute } from './rules.js';

// 프로그램 조회 SQL: 센터 정보 + 수업 요일 + 유효 신청 수 + 마지막 신청 시각을 한 번에
export const PROGRAM_SELECT = `
  SELECT p.*,
         c.name AS center_name,
         (c.approval_status = 'APPROVED' AND c.operation_status = 'ACTIVE' AND c.deleted_at IS NULL) AS center_public,
         (SELECT GROUP_CONCAT(w.weekday ORDER BY w.weekday) FROM program_weekday w WHERE w.program_id = p.id) AS weekdays,
         (SELECT COUNT(*) FROM program_application a WHERE a.program_id = p.id AND a.enrollment_status = 'APPLIED') AS applicant_count,
         (SELECT MAX(a.applied_at) FROM program_application a WHERE a.program_id = p.id AND a.enrollment_status = 'APPLIED') AS last_applied_at
    FROM program p
    JOIN center c ON c.id = p.center_id`;

// 일반 사용자에게 보이는 프로그램: 공개 + 제한 아님 + 삭제 안 됨 + 센터도 공개
export const PUBLIC_PROGRAM_WHERE = `p.visibility = 'PUBLIC' AND p.restricted = FALSE AND p.deleted_at IS NULL
  AND c.approval_status = 'APPROVED' AND c.operation_status = 'ACTIVE' AND c.deleted_at IS NULL`;

// DB 행 → 계산에 쓰는 모델
export function programModel(row) {
  const publicVisible = row.visibility === 'PUBLIC' && !row.restricted && !row.deleted_at && Boolean(row.center_public);
  return {
    id: row.id,
    centerId: row.center_id,
    centerName: row.center_name,
    name: row.name,
    sport: row.sport,
    description: row.description,
    imageId: row.image_id,
    fee: Number(row.fee),
    startDate: row.start_date,
    endDate: row.end_date,
    weekdays: row.weekdays ? String(row.weekdays).split(',').map(Number) : [],
    startTime: String(row.start_time).slice(0, 5),
    endTime: String(row.end_time).slice(0, 5),
    capacity: row.capacity,
    applicationStartAt: row.application_start,
    applicationEndAt: row.application_end,
    applicationStart: toKoreaMinute(row.application_start),
    applicationEnd: toKoreaMinute(row.application_end),
    applicationType: row.application_type === 'CONSULTATION' ? 'consultation' : 'direct',
    recruitmentControl: row.recruitment_control,
    managementStatus: row.recruitment_control, // ACTIVE | PAUSED (공개 여부는 visibility)
    visibility: row.visibility,
    restricted: Boolean(row.restricted),
    publicVisible,
    applicantCount: Number(row.applicant_count || 0),
    lastApplicationAt: row.last_applied_at instanceof Date ? row.last_applied_at.toISOString() : '',
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : row.updated_at,
    version: row.version,
    row,
  };
}

// API 응답 (프론트 화면 모델 필드명 기준, PLAYON_API_SPEC.md API-24)
export function toProgramDto(row, { now = new Date(), manager = false } = {}) {
  const m = programModel(row);
  const status = applicationStatus(m, now);
  const dto = {
    id: m.id,
    centerId: m.centerId,
    centerName: m.centerName,
    name: m.name,
    sport: m.sport,
    description: m.description,
    imageId: m.imageId,
    imageUrl: imageUrl(m.imageId),
    fee: m.fee,
    startDate: m.startDate,
    endDate: m.endDate,
    weekdays: m.weekdays,
    startTime: m.startTime,
    endTime: m.endTime,
    capacity: m.capacity,
    applicationStart: m.applicationStart,
    applicationEnd: m.applicationEnd,
    applicationType: m.applicationType,
    managementStatus: m.visibility === 'PRIVATE' ? 'INACTIVE' : m.recruitmentControl, // 프론트 호환 값
    publicVisible: m.publicVisible,
    applicantCount: m.applicantCount,
    remainingSeats: Math.max(0, m.capacity - m.applicantCount),
    lastApplicationAt: m.lastApplicationAt,
    canApply: status.applicationStatus === '신청 가능',
    applicationStatus: status.applicationStatus,
    firstSessionDate: status.firstSessionDate,
    nextSessionDate: status.nextSessionDate,
    sessionCount: status.sessionCount,
    schedule: scheduleText(m),
    createdAt: m.createdAt,
    updatedAt: m.updatedAt,
    version: m.version,
  };
  if (manager) {
    Object.assign(dto, {
      visibility: m.visibility,
      recruitmentControl: m.recruitmentControl,
      restricted: m.restricted,
      restrictedReason: row.restricted_reason,
      restrictedAt: row.restricted_at instanceof Date ? row.restricted_at.toISOString() : null,
    });
  }
  return dto;
}
