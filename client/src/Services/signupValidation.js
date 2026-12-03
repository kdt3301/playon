// 서버와 무관한 프론트엔드 입력 검증입니다. 서버에서도 동일한 검증이 필요합니다.
export const initialSignupValues = {
  name: '',
  email: '',
  password: '',
  confirmPassword: '',
  phone: '',
  birthDate: '',
  terms: false,
  privacy: false,
};

export function validateEmail(email) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim())) {
    return '올바른 이메일 주소를 입력해 주세요.';
  }
  return '';
}

export function validateSignup(values, today = new Date(), { emailVerified = true } = {}) {
  const errors = {};
  if (!values.name.trim()) errors.name = '닉네임(이름)을 입력해 주세요.';
  const emailError = validateEmail(values.email);
  if (emailError) errors.email = emailError;
  else if (!emailVerified) errors.email = '이메일 인증을 먼저 완료해 주세요.';
  if (values.password.length < 8) errors.password = '비밀번호는 8자 이상 입력해 주세요.';
  if (!values.confirmPassword) errors.confirmPassword = '비밀번호를 한 번 더 입력해 주세요.';
  else if (values.password !== values.confirmPassword) errors.confirmPassword = '비밀번호가 일치하지 않습니다.';
  if (!/^0\d{1,2}-?\d{3,4}-?\d{4}$/.test(values.phone.trim())) errors.phone = '올바른 전화번호를 입력해 주세요. 예: 010-1234-5678';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(values.birthDate);
  if (!match) errors.birthDate = '생년월일을 선택해 주세요.';
  else {
    const [, year, month, day] = match.map(Number);
    const birth = new Date(year, month - 1, day);
    const endOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (year < 1900 || birth.getFullYear() !== year || birth.getMonth() !== month - 1 || birth.getDate() !== day || birth > endOfToday) {
      errors.birthDate = '1900년부터 오늘까지의 유효한 생년월일을 선택해 주세요.';
    }
  }
  if (!values.terms) errors.terms = '필수 이용약관에 동의해 주세요.';
  if (!values.privacy) errors.privacy = '필수 개인정보 수집 및 이용에 동의해 주세요.';
  return errors;
}
