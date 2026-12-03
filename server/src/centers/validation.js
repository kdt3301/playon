// 센터 등록 신청 입력 검사 (프론트 client/src/Utils/centerApplications.js, operatingHours.js 와 같은 규칙)

export const SPORTS = Object.freeze([
  '헬스', '수영', '요가', '필라테스', '배드민턴', '테니스', '축구', '탁구', '클라이밍',
  '골프', '파크골프', '농구', '스피닝', '댄스', '풋살', '족구', '야구',
  '에어로빅', '체조', '아쿠아로빅', '유도', '볼링',
]);
const PHONE_PATTERN = /^0\d{1,2}-?\d{3,4}-?\d{4}$/;
const HOURS_MESSAGE = '운영시간을 09:00 ~ 21:00 형식으로 입력해 주세요. 자정 이후는 익일을 표시해 주세요.';

// "09:00 ~ 21:00", "평일 09:00 ~ 21:00 / 주말 10:00 ~ 18:00", "22:00 ~ 익일 02:00", "주말 휴무"
export function validateOperatingHours(value, { allowClosed = false } = {}) {
  if (typeof value !== 'string' || !value.trim()) return HOURS_MESSAGE;
  let openRanges = 0;
  for (const segment of value.trim().split(/\s*(?:\/|,|;|\n)\s*/)) {
    if (/^(?:(?:평일|주말|매일|공휴일)\s*)?휴무$/.test(segment)) continue;
    const match = /^(?:(?:평일|주말|매일|공휴일)\s*)?(\d{1,2}):(\d{2})\s*[~～\-–—]\s*(익일\s*)?(\d{1,2}):(\d{2})$/.exec(segment);
    if (!match) return HOURS_MESSAGE;
    const [, sh, sm, nextDay, eh, em] = match;
    const [h1, m1, h2, m2] = [sh, sm, eh, em].map(Number);
    if (h1 > 23 || m1 > 59 || h2 > 24 || m2 > 59 || (h2 === 24 && m2 !== 0)) return HOURS_MESSAGE;
    const duration = h2 * 60 + m2 + (nextDay ? 1440 : 0) - (h1 * 60 + m1);
    if (duration <= 0 || duration > 1440) return HOURS_MESSAGE;
    openRanges += 1;
  }
  return openRanges || allowClosed ? '' : HOURS_MESSAGE;
}

const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max + 1) : '');
const validCoordinate = (value, limit) => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit;

export function normalizeWhitespace(value) {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
}

const WEBSITE_URL_ERROR = '올바른 홈페이지 URL 형식으로 입력해 주세요. (예: https://www.example.or.kr)';

export function normalizeWebsiteUrl(raw) {
  if (raw === undefined || raw === null) return { value: null, error: '' };
  if (typeof raw !== 'string') return { value: null, error: WEBSITE_URL_ERROR };
  const trimmed = raw.trim();
  if (!trimmed) return { value: null, error: '' };
  if (/\s/.test(trimmed)) return { value: null, error: WEBSITE_URL_ERROR };

  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
  if (hasScheme && !/^https?:\/\//i.test(trimmed)) {
    return { value: null, error: 'http:// 또는 https://로 시작하는 홈페이지 URL을 입력해 주세요.' };
  }
  const candidate = hasScheme ? trimmed : `https://${trimmed}`;
  if (candidate.length > 500) {
    return { value: null, error: '홈페이지 URL은 500자 이내로 입력해 주세요.' };
  }

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return { value: null, error: WEBSITE_URL_ERROR };
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    return { value: null, error: 'http:// 또는 https://로 시작하는 홈페이지 URL을 입력해 주세요.' };
  }
  const host = parsed.hostname || '';
  if (!host || !host.includes('.') || host.startsWith('.') || host.endsWith('.')) {
    return { value: null, error: WEBSITE_URL_ERROR };
  }
  return { value: candidate, error: '' };
}

export function validateCenterApplication(body) {
  const input = body && typeof body === 'object' ? body : {};
  const rawWebsiteUrl = input.websiteUrl !== undefined ? input.websiteUrl : input.website_url;
  const websiteCheck = normalizeWebsiteUrl(rawWebsiteUrl);
  const values = {
    name: normalizeWhitespace(text(input.name, 150)),
    representative: text(input.representative, 100),
    contact: text(input.contact, 20),
    address: normalizeWhitespace(text(input.address, 300)),
    detailAddress: normalizeWhitespace(text(input.detailAddress, 200)) || null,
    description: text(input.description, 5000),
    sports: Array.isArray(input.sports) ? [...new Set(input.sports.filter(s => typeof s === 'string').map(s => s.trim()))] : [],
    operatingHours: text(input.operatingHours, 200),
    weekdayHours: text(input.weekdayHours, 200) || null,
    weekendHours: text(input.weekendHours, 200) || null,
    holidays: text(input.holidays, 500) || null,
    facilities: text(input.facilities, 5000),
    websiteUrl: websiteCheck.value,
  };
  const errors = {};
  const required = {
    name: '센터명을 입력해 주세요.', representative: '대표자 또는 운영 담당자 이름을 입력해 주세요.', contact: '연락처를 입력해 주세요.',
    address: '센터 주소를 입력해 주세요.', description: '센터 소개를 입력해 주세요.', operatingHours: '운영시간을 입력해 주세요.', facilities: '주요 시설 정보를 입력해 주세요.',
  };
  for (const [field, message] of Object.entries(required)) if (!values[field]) errors[field] = message;
  const limits = { name: 150, representative: 100, address: 300, detailAddress: 200 };
  for (const [field, max] of Object.entries(limits)) if (values[field] && values[field].length > max) errors[field] = `${max}자 이내로 입력해 주세요.`;
  if (values.contact && !PHONE_PATTERN.test(values.contact)) errors.contact = '올바른 연락처를 입력해 주세요.';
  if (websiteCheck.error) errors.websiteUrl = websiteCheck.error;
  for (const field of ['operatingHours', 'weekdayHours', 'weekendHours']) {
    if (values[field]) {
      const error = validateOperatingHours(values[field], { allowClosed: field !== 'operatingHours' });
      if (error) errors[field] = error;
    }
  }
  if (!values.sports.length || values.sports.some(sport => !SPORTS.includes(sport))) errors.sports = '운영 종목을 하나 이상 선택해 주세요.';

  // 좌표 필수 검증: 실제 지도/주소 검색으로 확인된 유효한 위도·경도만 허용 (임의/누락 좌표 차단)
  const latOk = validCoordinate(input.latitude, 90);
  const lngOk = validCoordinate(input.longitude, 180);
  const nonZero = !(latOk && lngOk && input.latitude === 0 && input.longitude === 0);
  if (!latOk || !nonZero) errors.latitude = '지도 검색으로 유효한 위치(위도)를 선택해 주세요.';
  if (!lngOk || !nonZero) errors.longitude = '지도 검색으로 유효한 위치(경도)를 선택해 주세요.';
  const coordsOk = latOk && lngOk && nonZero;
  values.latitude = coordsOk ? Number(input.latitude.toFixed(7)) : null;
  values.longitude = coordsOk ? Number(input.longitude.toFixed(7)) : null;
  // 시/구 단위 지역명: 주소 앞 3단어 (프론트와 같은 규칙)
  values.region = values.address.split(/\s+/).slice(0, 3).join(' ').slice(0, 150) || null;
  return { values, errors };
}

export function validateCenterUpdate(body, existing) {
  const input = body && typeof body === 'object' ? body : {};
  const has = key => Object.prototype.hasOwnProperty.call(input, key);
  const errors = {};

  const name = has('name') ? normalizeWhitespace(text(input.name, 150)) : normalizeWhitespace(existing.name);
  const address = has('address') ? normalizeWhitespace(text(input.address, 300)) : normalizeWhitespace(existing.address);
  const detailAddress = has('detailAddress') || has('detail_address')
    ? (normalizeWhitespace(text(has('detailAddress') ? input.detailAddress : input.detail_address, 200)) || null)
    : (normalizeWhitespace(existing.detail_address) || null);
  const description = has('description') ? text(input.description, 5000) : (existing.description || '');
  const facilities = has('facilities') ? text(input.facilities, 5000) : (existing.facilities_info || '');
  const weekdayHours = has('weekdayHours') ? (text(input.weekdayHours, 200) || null) : (existing.weekday_hours || null);
  const weekendHours = has('weekendHours') ? (text(input.weekendHours, 200) || null) : (existing.weekend_hours || null);
  const holidays = has('holidays') ? (text(input.holidays, 500) || null) : (existing.holidays || null);

  let operatingHours = has('operatingHours') ? text(input.operatingHours, 200) : (existing.operating_hours || '');
  if (!has('operatingHours') && (has('weekdayHours') || has('weekendHours'))) {
    const parts = [weekdayHours ? `평일 ${weekdayHours}` : '', weekendHours ? `주말 ${weekendHours}` : ''].filter(Boolean);
    if (parts.length) operatingHours = parts.join(' / ');
  }

  let websiteUrl = existing.website_url || null;
  if (has('websiteUrl') || has('website_url')) {
    const rawWebsiteUrl = has('websiteUrl') ? input.websiteUrl : input.website_url;
    const websiteCheck = normalizeWebsiteUrl(rawWebsiteUrl);
    if (websiteCheck.error) errors.websiteUrl = websiteCheck.error;
    websiteUrl = websiteCheck.value;
  }

  if (!name) errors.name = '센터명을 입력해 주세요.';
  if (!address) errors.address = '센터 주소를 입력해 주세요.';
  if (name.length > 150) errors.name = '150자 이내로 입력해 주세요.';
  if (address.length > 300) errors.address = '300자 이내로 입력해 주세요.';
  if (detailAddress && detailAddress.length > 200) errors.detailAddress = '200자 이내로 입력해 주세요.';

  if (has('operatingHours') || has('weekdayHours') || has('weekendHours')) {
    if (!operatingHours) errors.operatingHours = '운영시간을 입력해 주세요.';
    for (const [field, val] of [['operatingHours', operatingHours], ['weekdayHours', weekdayHours], ['weekendHours', weekendHours]]) {
      if (val) {
        const err = validateOperatingHours(val, { allowClosed: field !== 'operatingHours' });
        if (err) errors[field] = err;
      }
    }
  }

  let sports = null;
  if (has('sports')) {
    sports = Array.isArray(input.sports) ? [...new Set(input.sports.filter(s => typeof s === 'string').map(s => s.trim()))] : [];
    if (!sports.length || sports.some(sport => !SPORTS.includes(sport))) {
      errors.sports = '운영 종목을 하나 이상 선택해 주세요.';
    }
  }

  let latitude = existing.latitude === null || existing.latitude === undefined ? null : Number(existing.latitude);
  let longitude = existing.longitude === null || existing.longitude === undefined ? null : Number(existing.longitude);
  if (has('latitude') || has('longitude')) {
    const latOk = validCoordinate(input.latitude, 90);
    const lngOk = validCoordinate(input.longitude, 180);
    const nonZero = !(latOk && lngOk && input.latitude === 0 && input.longitude === 0);
    if (!latOk || !nonZero) errors.latitude = '지도 검색으로 유효한 위치(위도)를 선택해 주세요.';
    if (!lngOk || !nonZero) errors.longitude = '지도 검색으로 유효한 위치(경도)를 선택해 주세요.';
    if (latOk && lngOk && nonZero) {
      latitude = Number(input.latitude.toFixed(7));
      longitude = Number(input.longitude.toFixed(7));
    }
  }

  const region = has('address')
    ? (address.split(/\s+/).slice(0, 3).join(' ').slice(0, 150) || null)
    : existing.region;

  return {
    values: {
      name,
      region,
      address,
      detailAddress,
      latitude,
      longitude,
      description,
      facilities,
      operatingHours,
      weekdayHours,
      weekendHours,
      holidays,
      websiteUrl,
      sports,
    },
    errors,
  };
}

export function requireReason(reason, message = '처리 사유를 입력해 주세요.') {
  const value = typeof reason === 'string' ? reason.trim() : '';
  return value ? { value: value.slice(0, 1000) } : { error: message };
}
