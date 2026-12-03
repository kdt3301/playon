import { validateOperatingHours } from './operatingHours.js';
import { isValidPosition } from './centerSearch.js';

export const centerApplicationStatuses = Object.freeze({
  HELD: '승인 보류',
  PENDING: '승인 대기',
  APPROVED: '승인 완료',
  REJECTED: '반려',
  SUSPENDED: '운영 중지 / 비공개',
});

export const sportsOptions = Object.freeze([
  '헬스', '수영', '요가', '필라테스', '배드민턴', '테니스', '축구', '탁구', '클라이밍',
  '골프', '파크골프', '농구', '스피닝', '댄스', '풋살', '족구', '야구',
  '에어로빅', '체조', '아쿠아로빅', '유도', '볼링',
]);

export const emptyCenterApplication = {
  name: '',
  representative: '',
  contact: '',
  address: '',
  detailAddress: '',
  websiteUrl: '',
  description: '',
  sports: [],
  operatingHours: '',
  weekdayHours: '',
  weekendHours: '',
  holidays: '',
  facilities: '',
};

const WEBSITE_URL_ERROR = '올바른 홈페이지 URL 형식으로 입력해 주세요. (예: https://www.example.or.kr)';

export function normalizeWebsiteUrl(raw) {
  if (typeof raw !== 'string') return { value: '', error: '' };
  const trimmed = raw.trim();
  if (!trimmed) return { value: '', error: '' };
  if (/\s/.test(trimmed)) return { value: '', error: WEBSITE_URL_ERROR };
  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
  if (hasScheme && !/^https?:\/\//i.test(trimmed)) {
    return { value: '', error: 'http:// 또는 https://로 시작하는 홈페이지 URL을 입력해 주세요.' };
  }
  const candidate = hasScheme ? trimmed : `https://${trimmed}`;
  if (candidate.length > 500) {
    return { value: '', error: '홈페이지 URL은 500자 이내로 입력해 주세요.' };
  }
  try {
    const parsed = new URL(candidate);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return { value: '', error: 'http:// 또는 https://로 시작하는 홈페이지 URL을 입력해 주세요.' };
    }
    const host = parsed.hostname || '';
    if (!host || !host.includes('.') || host.startsWith('.') || host.endsWith('.')) {
      return { value: '', error: WEBSITE_URL_ERROR };
    }
    return { value: candidate, error: '' };
  } catch {
    return { value: '', error: WEBSITE_URL_ERROR };
  }
}

export function hasVerifiedCenterCoordinates(address, coordinates) {
  const trimmed = typeof address === 'string' ? address.trim() : '';
  return Boolean(
    trimmed
    && coordinates
    && coordinates.address === trimmed
    && isValidPosition(coordinates)
    && !(coordinates.latitude === 0 && coordinates.longitude === 0),
  );
}

export function validateCenterImage(file) {
  if (!file) return '대표 이미지를 선택해 주세요.';
  const extensions = { 'image/jpeg': /\.jpe?g$/i, 'image/png': /\.png$/i, 'image/webp': /\.webp$/i };
  if (!extensions[file.type]?.test(file.name)) return 'JPG, PNG, WebP 이미지만 사용할 수 있습니다.';
  if (!Number.isFinite(file.size) || file.size <= 0 || file.size > 5 * 1024 * 1024) return '이미지는 5MB 이하의 비어 있지 않은 파일이어야 합니다.';
  return '';
}

export function composeOperatingHours(weekdayHours, weekendHours, fallback = '') {
  const clean = (value, prefix) => (typeof value === 'string' ? value.trim().replace(new RegExp(`^${prefix}\\s*`), '') : '');
  const weekday = clean(weekdayHours, '평일');
  const weekend = clean(weekendHours, '주말');
  const parts = [];
  if (weekday) parts.push(`평일 ${weekday}`);
  if (weekend) parts.push(`주말 ${weekend}`);
  return parts.length ? parts.join(' / ') : (typeof fallback === 'string' ? fallback.trim() : '');
}

export function validateCenterApplication(values, imageOrCoordinates = null, staticMapImage = null, coordinatesArg = null) {
  const isCoordsArg = Boolean(imageOrCoordinates && typeof imageOrCoordinates === 'object' && 'latitude' in imageOrCoordinates && 'longitude' in imageOrCoordinates);
  const image = isCoordsArg ? null : imageOrCoordinates;
  const coordinates = isCoordsArg ? imageOrCoordinates : coordinatesArg;
  const errors = {};
  const required = {
    name: '센터명을 입력해 주세요.',
    representative: '대표자 또는 운영 담당자 이름을 입력해 주세요.',
    contact: '연락처를 입력해 주세요.',
    address: '지도 검색으로 실제 스포츠센터나 도로명 주소를 선택해 주세요.',
    description: '센터 소개를 입력해 주세요.',
    weekdayHours: '평일 운영시간을 입력해 주세요.',
    weekendHours: '주말 운영시간을 입력해 주세요. (휴무 시 "휴무" 입력)',
    facilities: '주요 시설 정보를 입력해 주세요.',
  };
  for (const [field, message] of Object.entries(required)) {
    if (!values[field]?.trim()) errors[field] = message;
  }
  if (!errors.address && !hasVerifiedCenterCoordinates(values.address, coordinates)) {
    errors.address = '지도 검색 결과에서 실제 위치를 선택해 좌표를 확인해 주세요.';
  }
  if (values.contact?.trim() && !/^0\d{1,2}-?\d{3,4}-?\d{4}$/.test(values.contact.trim())) {
    errors.contact = '올바른 연락처를 입력해 주세요.';
  }
  if (values.websiteUrl?.trim()) {
    const urlCheck = normalizeWebsiteUrl(values.websiteUrl);
    if (urlCheck.error) errors.websiteUrl = urlCheck.error;
  }
  for (const field of ['weekdayHours', 'weekendHours']) {
    if (values[field]?.trim()) {
      const error = validateOperatingHours(values[field], { allowClosed: true });
      if (error) errors[field] = error;
    }
  }
  if (!errors.weekdayHours && !errors.weekendHours) {
    const combined = composeOperatingHours(values.weekdayHours, values.weekendHours, values.operatingHours);
    const combinedError = validateOperatingHours(combined, { allowClosed: false });
    if (combinedError) errors.weekdayHours = '평일 또는 주말 중 최소 한 곳에는 실제 운영시간을 입력해 주세요.';
  }
  if (!values.sports?.length || values.sports.some(sport => !sportsOptions.includes(sport))) {
    errors.sports = '운영 종목을 하나 이상 선택해 주세요.';
  }
  if (image) {
    const imageError = validateCenterImage(image);
    if (imageError) errors.image = imageError;
  }
  if (staticMapImage) {
    const mapError = validateCenterImage(staticMapImage);
    if (mapError) errors.staticMapImage = mapError;
  }
  return errors;
}
