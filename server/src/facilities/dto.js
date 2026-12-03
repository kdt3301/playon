import { imageUrl } from '../routes/images.js';
import { clock, reservationPolicy } from './rules.js';
import { toIso } from '../sql.js';

// 시설 조회 SQL: 시설 + 소속 센터(운영 상태·운영 시간) + 운영 요일
export const FACILITY_SELECT = `
  SELECT f.*,
         c.name AS center_name, c.region AS center_region, c.address AS center_address,
         c.operating_hours, c.weekday_hours, c.weekend_hours, c.business_status,
         (c.approval_status = 'APPROVED' AND c.operation_status = 'ACTIVE' AND c.deleted_at IS NULL) AS center_public,
         (SELECT GROUP_CONCAT(w.weekday ORDER BY w.weekday) FROM facility_weekday w WHERE w.facility_id = f.id) AS weekdays
    FROM facility f
    JOIN center c ON c.id = f.center_id`;

// 회원에게 보이는 시설: 공개 + 제한 안 됨 + 삭제 안 됨 + 소속 센터가 승인·운영 중
export const PUBLIC_FACILITY_WHERE = `f.visibility = 'PUBLIC' AND f.restricted = FALSE AND f.deleted_at IS NULL
  AND c.approval_status = 'APPROVED' AND c.operation_status = 'ACTIVE' AND c.deleted_at IS NULL`;


// DB 행 → 규칙 계산에 쓰는 모델
export function facilityModel(row) {
  return {
    id: row.id,
    centerId: row.center_id,
    name: row.name,
    type: row.type,
    description: row.description,
    rules: row.rules,
    location: row.location,
    maxCapacity: row.max_capacity,
    openTime: clock(row.open_time),
    closeTime: clock(row.close_time),
    slotMinutes: Number(row.slot_minutes),
    hourlyFee: Number(row.hourly_fee),
    weekdays: row.weekdays ? String(row.weekdays).split(',').map(Number) : [],
    managementStatus: row.visibility === 'PRIVATE' ? 'INACTIVE' : row.booking_control,
    visibility: row.visibility,
    bookingControl: row.booking_control,
    restricted: Boolean(row.restricted),
    publicVisible: row.visibility === 'PUBLIC' && !row.restricted && !row.deleted_at && Boolean(row.center_public),
    version: row.version,
    center: {
      id: row.center_id, name: row.center_name, region: row.center_region, address: row.center_address,
      operatingHours: row.operating_hours, weekdayHours: row.weekday_hours, weekendHours: row.weekend_hours,
      businessStatus: row.business_status,
    },
  };
}

// API 응답 (프론트 facilityStoreCore decorate() 화면 모델 기준)
export function toFacilityDto(row, { manager = false, canReserve } = {}) {
  const f = facilityModel(row);
  const dto = {
    id: f.id,
    centerId: f.centerId,
    centerName: f.center.name,
    region: f.center.region || '',
    address: f.center.address || '',
    name: f.name,
    type: f.type,
    description: f.description,
    rules: f.rules,
    location: f.location,
    maxCapacity: f.maxCapacity,
    openTime: f.openTime,
    closeTime: f.closeTime,
    slotMinutes: f.slotMinutes,
    hourlyFee: f.hourlyFee,
    weekdays: f.weekdays,
    managementStatus: f.managementStatus,
    publicVisible: f.publicVisible,
    canReserve: canReserve ?? (f.publicVisible && f.bookingControl === 'ACTIVE' && f.center.businessStatus === 'OPEN'),
    imageId: row.image_id,
    imageUrl: imageUrl(row.image_id),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    version: f.version,
  };
  if (manager) {
    Object.assign(dto, {
      visibility: f.visibility,
      bookingControl: f.bookingControl,
      restricted: f.restricted,
      restrictedReason: row.restricted_reason,
      restrictedAt: toIso(row.restricted_at),
    });
  }
  return dto;
}

// 예약 조회 SQL: 예약 + 시설 + 센터 + 회원(운영자 화면에서만 이름·전화번호 사용)
export const RESERVATION_SELECT = `
  SELECT r.*,
         f.name AS facility_name, f.center_id, c.name AS center_name,
         u.display_name AS member_name, u.phone AS member_phone
    FROM facility_reservation r
    JOIN facility f ON f.id = r.facility_id
    JOIN center c ON c.id = f.center_id
    JOIN \`user\` u ON u.id = r.user_id`;

const STATUS_LABEL = { CONFIRMED: '예약 확정', PENDING: '예약 대기', CANCELLED: '예약 취소' };

export function toReservationDto(row, { now = new Date(), withMember = false } = {}) {
  const startTime = clock(row.start_time);
  const endTime = clock(row.end_time);
  const model = { reservationStatus: row.reservation_status, date: row.reservation_date, startTime, endTime };
  const { canEdit, canCancel, reason } = reservationPolicy(model, now);
  const dto = {
    id: row.id,
    facilityId: row.facility_id,
    memberId: row.user_id,
    centerId: row.center_id,
    facilityName: row.facility_name,
    centerName: row.center_name,
    displayNumber: row.display_number,
    date: row.reservation_date,
    startTime,
    endTime,
    time: `${startTime} ~ ${endTime}`, // 프론트 호환
    status: STATUS_LABEL[row.reservation_status],
    reservationStatus: row.reservation_status,
    estimatedFee: Number(row.estimated_fee),
    appliedAt: toIso(row.applied_at),
    updatedAt: toIso(row.updated_at),
    cancelledAt: toIso(row.cancelled_at),
    canEdit,
    canCancel,
    reason,
    kind: '대관', // 프론트 getMyReservations 와 같은 이름
    version: row.version,
  };
  if (withMember) dto.member = { displayName: row.member_name, phone: row.member_phone };
  return dto;
}
