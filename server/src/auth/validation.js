import { koreaDate } from './userDto.js';

// 프론트 client/src/Services/signupValidation.js 와 같은 규칙을 서버에서 다시 검사합니다.
export const USERNAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{3,19}$/;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^0\d{1,2}-?\d{3,4}-?\d{4}$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const text = value => (typeof value === 'string' ? value.trim() : '');

export const normalizeEmail = value => text(value).toLowerCase();

// 비밀번호 규칙 (회원가입·비밀번호 재설정 공통). 문제가 없으면 '' 를 돌려줍니다.
export function passwordError(password) {
  if (typeof password !== 'string' || password.length < 8) return '비밀번호는 8자 이상 입력해 주세요.';
  if (password.length > 128) return '비밀번호는 128자 이하로 입력해 주세요.';
  return '';
}

export function validUsername(value) {
  return typeof value === 'string' && USERNAME_PATTERN.test(value);
}

function validBirthDate(value, today) {
  const match = DATE_PATTERN.exec(value || '');
  if (!match) return false;
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return y >= 1900 && date.getUTCMonth() === m - 1 && date.getUTCDate() === d && value <= today;
}

export function validateSignup(body, now = new Date()) {
  const input = body && typeof body === 'object' ? body : {};
  const rawUsername = typeof input.username === 'string' ? input.username.trim() : '';
  const rawPhone = text(input.phone);
  const rawBirthDate = text(input.birthDate);
  const values = {
    name: text(input.displayName ?? input.name),
    username: rawUsername || null,
    email: normalizeEmail(input.email),
    emailVerified: input.emailVerified !== false,
    password: typeof input.password === 'string' ? input.password : '',
    phone: rawPhone || null,
    birthDate: rawBirthDate || null,
    terms: input.terms === true,
    privacy: input.privacy === true,
  };
  const errors = {};
  if (!values.name) errors.name = '닉네임(이름)을 입력해 주세요.';
  else if (values.name.length > 50) errors.name = '닉네임(이름)은 50자 이내로 입력해 주세요.';
  // username은 선택 항목(NULL 허용). 전달된 경우에만 형식을 검증합니다.
  if (values.username !== null && !validUsername(values.username)) {
    errors.username = '영문으로 시작하는 4~20자의 영문, 숫자, 밑줄을 입력해 주세요.';
  }
  if (!EMAIL_PATTERN.test(values.email) || values.email.length > 254) {
    errors.email = '올바른 이메일 주소를 입력해 주세요.';
  } else if (!values.emailVerified) {
    errors.email = '이메일 인증을 먼저 완료해 주세요.';
  }
  if (passwordError(values.password)) errors.password = passwordError(values.password);
  if (values.phone !== null && !PHONE_PATTERN.test(values.phone)) {
    errors.phone = '올바른 전화번호를 입력해 주세요. 예: 010-1234-5678';
  }
  if (values.birthDate !== null && !validBirthDate(values.birthDate, koreaDate(now))) {
    errors.birthDate = '1900년부터 오늘까지의 유효한 생년월일을 선택해 주세요.';
  }
  if (!values.terms) errors.terms = '필수 이용약관에 동의해 주세요.';
  if (!values.privacy) errors.privacy = '필수 개인정보 수집 및 이용에 동의해 주세요.';
  return { values, errors };
}

export function validateLogin(body) {
  const input = body && typeof body === 'object' ? body : {};
  const values = {
    email: normalizeEmail(input.email),
    password: typeof input.password === 'string' ? input.password : '',
  };
  const errors = {};
  if (!values.email) errors.email = '이메일을 입력해 주세요.';
  if (!values.password) errors.password = '비밀번호를 입력해 주세요.';
  return { values, errors };
}

// 회원정보 수정: 이름·전화번호만 변경 가능 (이메일 = 로그인 아이디라 변경 불가)
export function validateProfileUpdate(body, current) {
  const input = body && typeof body === 'object' ? body : {};
  const errors = {};
  const values = {};
  if ('displayName' in input) {
    values.displayName = text(input.displayName);
    if (!values.displayName) errors.displayName = '이름을 입력해 주세요.';
    else if (values.displayName.length > 50) errors.displayName = '이름은 50자 이내로 입력해 주세요.';
  }
  if ('phone' in input) {
    values.phone = text(input.phone) || null;
    if (values.phone && !PHONE_PATTERN.test(values.phone)) errors.phone = '올바른 전화번호를 입력해 주세요. 예: 010-1234-5678';
  }
  if ('email' in input && normalizeEmail(input.email) !== current.email) errors.email = '이메일(로그인 아이디)은 변경할 수 없습니다.';
  if (!Object.keys(values).length && !Object.keys(errors).length) errors.form = '변경할 항목이 없습니다.';
  return { values, errors };
}
