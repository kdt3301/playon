// 센터 월간 공식 일정 5가지 유형 메타 및 날짜 계산 유틸

export const CENTER_SCHEDULE_TYPES = Object.freeze([
  { value: 'HOLIDAY', label: '휴관일', badgeClass: 'is-holiday' },
  { value: 'EXISTING_REG', label: '기존회원 접수', badgeClass: 'is-existing-reg' },
  { value: 'NEW_REG', label: '신규회원 접수', badgeClass: 'is-new-reg' },
  { value: 'LOTTERY', label: '추첨·발표', badgeClass: 'is-lottery' },
  { value: 'EVENT', label: '기타·행사', badgeClass: 'is-event' },
]);

const TYPE_MAP = Object.fromEntries(CENTER_SCHEDULE_TYPES.map(item => [item.value, item]));

export function scheduleTypeMeta(type) {
  return TYPE_MAP[type] || TYPE_MAP.EVENT;
}

export function schedulesOnDate(items, date) {
  if (!Array.isArray(items) || !date) return [];
  return items.filter(item => item.startDate <= date && item.endDate >= date);
}

export function formatSchedulePeriod(startDate, endDate) {
  if (!startDate) return '';
  if (!endDate || startDate === endDate) return startDate;
  return `${startDate} ~ ${endDate}`;
}

export function parseMonthParts(month) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(month || ''));
  if (!match) {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  }
  return { year: Number(match[1]), month: Number(match[2]) };
}
