import { imageUrl } from '../routes/images.js';
import { toIso } from '../sql.js';
// DB 행 → API 응답 (프론트 화면 모델 필드명 기준: client/src/Services/centerApplicationStoreCore.js publicCenter)

const BUSINESS_LABEL = { OPEN: '운영 중', TEMPORARILY_CLOSED: '임시 휴관', PREPARING: '운영 준비 중' };
const toNumber = value => (value === null || value === undefined ? null : Number(value));
const sportsOf = value => (typeof value === 'string' && value ? value.split(',') : Array.isArray(value) ? value : []);

export function toCenterDto(row) {
  const dto = {
    id: row.id,
    name: row.name,
    region: row.region,
    address: row.address,
    detailAddress: row.detail_address,
    latitude: toNumber(row.latitude),
    longitude: toNumber(row.longitude),
    sports: sportsOf(row.sports),
    description: row.description,
    facilities: row.facilities_info,
    operatingHours: row.operating_hours,
    weekdayHours: row.weekday_hours,
    weekendHours: row.weekend_hours,
    holidays: row.holidays,
    websiteUrl: row.website_url || null,
    approvalStatus: row.operation_status === 'SUSPENDED' || row.deleted_at ? 'SUSPENDED' : row.approval_status,
    businessStatus: row.business_status,
    status: BUSINESS_LABEL[row.business_status] || '운영 중', // 프론트 카드의 상태 문구
    imageId: row.representative_image_id,
    imageUrl: imageUrl(row.representative_image_id),
    staticMapImageId: row.static_map_image_id,
    staticMapImageUrl: imageUrl(row.static_map_image_id),
  };
  if (row.distance_km !== undefined && row.distance_km !== null) dto.distanceKm = Math.round(Number(row.distance_km) * 100) / 100;
  if (row.contact !== undefined) dto.contact = row.contact || null;
  return dto;
}

export function toCenterFacilitySummaryDto(row) {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    location: row.location || '',
    maxCapacity: row.max_capacity === null || row.max_capacity === undefined ? null : Number(row.max_capacity),
    openTime: String(row.open_time).slice(0, 5),
    closeTime: String(row.close_time).slice(0, 5),
    hourlyFee: Number(row.hourly_fee),
    weekdays: row.weekdays ? String(row.weekdays).split(',').map(Number) : [],
    bookingControl: row.booking_control,
  };
}

// 관리자 화면용: 운영 중지 사유 등 추가
export function toManagedCenterDto(row) {
  return {
    ...toCenterDto(row),
    operationStatus: row.operation_status,
    suspendedReason: row.suspended_reason,
    suspendedAt: toIso(row.suspended_at),
    deletedAt: toIso(row.deleted_at),
    version: row.version,
  };
}

// 센터 신청: 신청자 본인·관리자용 (연락처·담당자 포함, 공개 목록에는 쓰지 않음)
export function toApplicationDto(row) {
  let sports = row.proposed_sports;
  if (typeof sports === 'string') sports = JSON.parse(sports);
  // 승인 후 센터가 운영 중지·삭제되면 신청 내역에도 SUSPENDED 로 표시 (프론트 상태 표 기준)
  const suspended = row.approval_status === 'APPROVED' && (row.center_operation_status === 'SUSPENDED' || row.center_deleted_at);
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.proposed_name,
    region: row.proposed_region,
    address: row.proposed_address,
    detailAddress: row.proposed_detail_address,
    latitude: toNumber(row.proposed_latitude),
    longitude: toNumber(row.proposed_longitude),
    sports,
    description: row.proposed_description,
    facilities: row.proposed_facilities_info,
    operatingHours: row.proposed_operating_hours,
    weekdayHours: row.proposed_weekday_hours,
    weekendHours: row.proposed_weekend_hours,
    holidays: row.proposed_holidays,
    websiteUrl: row.proposed_website_url || null,
    representative: row.representative_name,
    contact: row.contact,
    imageId: row.representative_image_id,
    imageUrl: imageUrl(row.representative_image_id),
    staticMapImageId: row.static_map_image_id,
    staticMapImageUrl: imageUrl(row.static_map_image_id),
    approvalStatus: suspended ? 'SUSPENDED' : row.approval_status,
    rejectionReason: row.approval_status === 'REJECTED' ? row.review_reason : '',
    reviewReason: row.review_reason,
    reviewerId: row.reviewed_by,
    reviewedAt: toIso(row.reviewed_at),
    submittedAt: toIso(row.submitted_at),
    centerId: row.approved_center_id,
    version: row.version,
  };
}
