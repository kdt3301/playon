// 고객센터 문의 유형·상태 이름과 입력 검사 (서버 server/src/routes/inquiries.js 와 같은 규칙)
export const inquiryCategories = Object.freeze({ RESERVATION: '예약·수강', CENTER: '센터 등록·운영', ACCOUNT: '계정', OTHER: '기타' });
export const inquiryStatuses = Object.freeze({ WAITING: '답변 대기', ANSWERED: '답변 완료' });
export const emptyInquiry = Object.freeze({ category: 'RESERVATION', title: '', content: '' });
export function validateInquiry(values) {
  const errors = {};
  if (!inquiryCategories[values.category]) errors.category = '문의 유형을 선택해 주세요.';
  const title = values.title.trim(), content = values.content.trim();
  if (!title) errors.title = '제목을 입력해 주세요.';
  else if (title.length > 150) errors.title = '제목은 150자 이내로 입력해 주세요.';
  if (!content) errors.content = '문의 내용을 입력해 주세요.';
  else if (content.length > 5000) errors.content = '문의 내용은 5000자 이내로 입력해 주세요.';
  return errors;
}
