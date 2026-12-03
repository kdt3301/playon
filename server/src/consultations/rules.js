// 상담 규칙: 입력 검사, 상태 이름, 상태 변경 허용 범위
// 프론트 client/src/Utils/consultations.js, Services/consultationStoreCore.js 와 같은 규칙입니다.

export const STATUS_LABEL = { RECEIVED: '상담 접수', IN_PROGRESS: '상담 진행 중', COMPLETED: '상담 완료', CONFIRMED: '수강 확정', CANCELLED: '상담 취소' };
export const METHOD_LABEL = { PHONE: '전화 상담', VISIT: '방문 상담' };
export const ACTIVE_STATUSES = ['RECEIVED', 'IN_PROGRESS', 'COMPLETED']; // 진행 중 상담 (같은 프로그램에 1건만)
export const CONSENT_VERSION = 'consultation-2026-11-01'; // 상담 개인정보 수집·이용 동의 문구 버전

// 운영자가 바꿀 수 있는 상태 (수강 확정은 회원 본인 동의로만 → 여기 없음)
export const OPERATOR_TRANSITIONS = {
  RECEIVED: ['IN_PROGRESS', 'COMPLETED', 'CANCELLED'],
  IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
  COMPLETED: ['CANCELLED'],
};

// '상담 완료' 같은 한글 이름이나 'COMPLETED' 코드 둘 다 받기
const codeOf = (map, value) => (map[value] ? value : Object.keys(map).find(key => map[key] === value) || null);
export const statusCode = value => codeOf(STATUS_LABEL, value);
export const methodCode = value => codeOf(METHOD_LABEL, value);

export function validateConsultation(body) {
  const input = body && typeof body === 'object' ? body : {};
  const errors = {};
  const contact = typeof input.contact === 'string' ? input.contact.trim() : '';
  const method = methodCode(input.consultationMethod ?? input.method);
  const preferredContactTime = typeof input.preferredContactTime === 'string' ? input.preferredContactTime.trim() : '';
  const message = typeof input.message === 'string' ? input.message.trim() : '';
  if (!/^0\d{1,2}-?\d{3,4}-?\d{4}$/.test(contact)) errors.contact = '올바른 연락처를 입력해 주세요.';
  if (!method) errors.consultationMethod = '상담 방식을 선택해 주세요.';
  if (input.consent !== true) errors.consent = '개인정보 수집·이용에 동의해 주세요.';
  if (message.length > 1000) errors.message = '문의 내용은 1000자 이내로 입력해 주세요.';
  if (preferredContactTime.length > 100) errors.preferredContactTime = '희망 시간대는 100자 이내로 입력해 주세요.';
  return { values: { contact, method, preferredContactTime: preferredContactTime || null, message: message || null }, errors };
}

// 회원 화면의 버튼 상태
export function memberActions(status) {
  return {
    canCancel: ACTIVE_STATUSES.includes(status),
    canConfirm: status === 'COMPLETED',
  };
}
