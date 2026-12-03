import { MOCK_MODE, api, apiRequest } from './apiClient.js';

// 센터 월간 일정 API
export async function fetchCenterSchedules({ centerId, year, month, signal } = {}) {
  if (!centerId || MOCK_MODE) return { centerId: centerId || '', year, month, items: [] };
  return api.get(`/centers/${encodeURIComponent(centerId)}/schedules`, {
    signal,
    query: { year, month },
  });
}

export async function createCenterSchedule(centerId, body) {
  return api.post(`/centers/${encodeURIComponent(centerId)}/schedules`, body);
}

export async function updateCenterSchedule(centerId, scheduleId, body) {
  return api.put(`/centers/${encodeURIComponent(centerId)}/schedules/${encodeURIComponent(scheduleId)}`, body);
}

export async function deleteCenterSchedule(centerId, scheduleId) {
  return api.delete(`/centers/${encodeURIComponent(centerId)}/schedules/${encodeURIComponent(scheduleId)}`);
}

export async function bulkSaveCenterSchedules(centerId, body) {
  return api.post(`/centers/${encodeURIComponent(centerId)}/schedules/bulk`, body);
}

// 센터 할인·혜택 API
export async function fetchCenterDiscounts({ centerId, signal } = {}) {
  if (!centerId || MOCK_MODE) return { centerId: centerId || '', items: [], note: '' };
  return api.get(`/centers/${encodeURIComponent(centerId)}/discounts`, { signal });
}

export async function createCenterDiscount(centerId, body) {
  return api.post(`/centers/${encodeURIComponent(centerId)}/discounts`, body);
}

export async function updateCenterDiscount(centerId, discountId, body) {
  return api.put(`/centers/${encodeURIComponent(centerId)}/discounts/${encodeURIComponent(discountId)}`, body);
}

export async function deleteCenterDiscount(centerId, discountId) {
  return api.delete(`/centers/${encodeURIComponent(centerId)}/discounts/${encodeURIComponent(discountId)}`);
}

export async function saveCenterDiscountNote(centerId, note) {
  return api.put(`/centers/${encodeURIComponent(centerId)}/discounts/note`, { note });
}

export async function bulkSaveCenterDiscounts(centerId, body) {
  return api.post(`/centers/${encodeURIComponent(centerId)}/discounts/bulk`, body);
}

// AI 자동 입력 API (운영자 전용: Gemini URL 할인표 · 이미지 일정표 추출)
export async function parseCenterDiscountsFromUrl(centerId, url) {
  return apiRequest('POST', `/centers/${encodeURIComponent(centerId)}/ai/parse-discounts-url`, {
    body: { url },
    silent: true,
  });
}

export async function parseCenterInfoFromUrl(url) {
  return apiRequest('POST', '/ai/parse-center-info', {
    body: { url },
    silent: true,
  });
}

export async function parseCenterSchedulesFromImage(centerId, { file, year, month }) {
  const formData = new FormData();
  formData.append('image', file);
  if (year) formData.append('year', String(year));
  if (month) formData.append('month', String(month));
  return apiRequest('POST', `/centers/${encodeURIComponent(centerId)}/ai/parse-schedules-image`, {
    rawBody: formData,
    silent: true,
  });
}

// 일반회원·게스트 AI 자연어 체육센터 추천 API (2단계 파이프라인)
export async function recommendCentersByAi({ query, latitude, longitude, radiusKm = 3, signal } = {}) {
  const body = { query };
  if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
    body.latitude = latitude;
    body.longitude = longitude;
    body.radiusKm = radiusKm;
  }
  return apiRequest('POST', '/ai/recommend-centers', {
    body,
    signal,
    silent: true,
  });
}

// 일반회원·운영자 AI 맞춤 주간 운동 시간표 생성 API
export async function generateAiWeeklyTimetable({
  prompt,
  preferredDays,
  preferredTimeSlot,
  weeklyFrequency,
  centerIds,
  signal,
} = {}) {
  return apiRequest('POST', '/ai/weekly-timetable', {
    body: {
      prompt,
      preferredDays,
      preferredTimeSlot,
      weeklyFrequency,
      centerIds,
    },
    signal,
    silent: true,
  });
}
