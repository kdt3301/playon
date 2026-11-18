export const genericResetNotice = '입력한 이메일이 가입되어 있다면 재설정 안내 메일이 발송됩니다';
export function validateResetEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? '' : '올바른 이메일 주소를 입력해 주세요.';
}
export function validateNewPassword(password, confirmation) {
  const errors = {};
  if (password.length < 8) errors.password = '비밀번호는 8자 이상 입력해 주세요.';
  if (!confirmation) errors.confirmation = '비밀번호를 한 번 더 입력해 주세요.';
  else if (password !== confirmation) errors.confirmation = '비밀번호가 일치하지 않습니다.';
  return errors;
}
// 프론트엔드 미리보기 경로이며 메일의 실제 링크 형식은 백엔드와 협의해야 합니다.
// 반환된 토큰은 현재 검증/변경 요청에서만 사용하고 React 상태/스토리지에 저장하지 않습니다.
export function readResetToken(hash) {
  const queryIndex = hash.indexOf('?');
  const params = new URLSearchParams(queryIndex < 0 ? '' : hash.slice(queryIndex + 1));
  const tokens = params.getAll('token');
  if (tokens.length > 1) throw new Error('ambiguous-reset-link');
  return tokens[0]?.trim() ? tokens[0] : '';
}
