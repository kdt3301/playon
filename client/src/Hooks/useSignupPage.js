import { useEffect, useRef, useState } from 'react';
import { signup } from '../Services/authApi.js';
import { initialSignupValues, validateEmail, validateSignup } from '../Services/signupValidation.js';
import { loginNotice } from '../Services/loginNavigation.js';

const EMAIL_VERIFY_DURATION_MS = 3000;

export default function useSignupPage() {
  const [values, setValues] = useState({ ...initialSignupValues });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [emailVerifyStatus, setEmailVerifyStatus] = useState('idle'); // 'idle' | 'verifying' | 'verified'
  const [verifiedEmail, setVerifiedEmail] = useState('');
  const verifyTimerRef = useRef(null);

  useEffect(() => () => {
    if (verifyTimerRef.current) clearTimeout(verifyTimerRef.current);
  }, []);

  const normalizedEmail = values.email.trim().toLowerCase();
  const isEmailVerified = emailVerifyStatus === 'verified' && Boolean(normalizedEmail) && verifiedEmail === normalizedEmail;

  function resetEmailVerification() {
    if (verifyTimerRef.current) {
      clearTimeout(verifyTimerRef.current);
      verifyTimerRef.current = null;
    }
    setEmailVerifyStatus('idle');
    setVerifiedEmail('');
  }

  function change(event) {
    const { name, value, type, checked } = event.target;
    setValues(previous => ({ ...previous, [name]: type === 'checkbox' ? checked : value }));
    setErrors(previous => ({ ...previous, [name]: undefined }));
    setMessage('');
    if (name === 'email') {
      resetEmailVerification();
    }
  }

  function verifyEmail() {
    if (pending || emailVerifyStatus === 'verifying' || isEmailVerified) return;
    const emailError = validateEmail(values.email);
    if (emailError) {
      setErrors(previous => ({ ...previous, email: emailError }));
      return;
    }
    const targetEmail = values.email.trim().toLowerCase();
    setErrors(previous => ({ ...previous, email: undefined }));
    setMessage('');
    setEmailVerifyStatus('verifying');
    if (verifyTimerRef.current) clearTimeout(verifyTimerRef.current);
    verifyTimerRef.current = setTimeout(() => {
      verifyTimerRef.current = null;
      setVerifiedEmail(targetEmail);
      setEmailVerifyStatus('verified');
    }, EMAIL_VERIFY_DURATION_MS);
  }

  async function submit(event) {
    event.preventDefault();
    if (pending || emailVerifyStatus === 'verifying') return;
    const nextErrors = validateSignup(values, new Date(), { emailVerified: isEmailVerified });
    setErrors(nextErrors);
    setMessage(!isEmailVerified && !validateEmail(values.email) ? '이메일 인증을 먼저 완료해 주세요.' : '');
    if (Object.keys(nextErrors).length) return;

    setPending(true);
    try {
      // POST /auth/signup → 가입만 하고 로그인은 하지 않음 (팀 결정: 가입 후 로그인 화면으로)
      await signup({ ...values, emailVerified: true });
      loginNotice.show('회원가입이 완료되었습니다. 로그인해 주세요.');
      window.location.hash = '/login';
      window.scrollTo(0, 0);
    } catch (error) {
      // 서버 입력 검사 결과(이메일 중복 등)를 각 입력칸 아래에 표시
      if (error.fieldErrors && Object.keys(error.fieldErrors).length) {
        setErrors(previous => ({ ...previous, ...error.fieldErrors }));
      }
      setMessage(error.message);
    } finally {
      setPending(false);
    }
  }

  return {
    values,
    errors,
    message,
    pending,
    emailVerifyStatus,
    isEmailVerified,
    change,
    verifyEmail,
    submit,
  };
}
