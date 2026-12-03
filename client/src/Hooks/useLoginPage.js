import { useState } from 'react';
import { guestLogin, login } from '../Services/authApi.js';
import { sessionStore } from '../Services/sessionStore.js';
import { loginNavigation, loginNotice } from '../Services/loginNavigation.js';

// 소셜 로그인 실패 시 서버가 #/login?socialError=코드 로 돌려보냄 (server/docs/02-social-login.md)
const SOCIAL_ERRORS = {
  CANCELLED: '소셜 로그인을 취소했습니다.',
  STATE_MISMATCH: '로그인 요청이 만료되었습니다. 다시 시도해 주세요.',
  PROVIDER_ERROR: '소셜 로그인 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
  EMAIL_REQUIRED: '이메일 제공에 동의해야 가입할 수 있습니다.',
  ACCOUNT_RESTRICTED: '이용이 제한된 계정입니다.',
  ACCOUNT_UNAVAILABLE: '사용할 수 없는 계정입니다.',
  NOT_CONFIGURED: '소셜 로그인 설정이 준비되지 않았습니다.',
};
const METHOD_LABEL = { password: '이메일·비밀번호', kakao: '카카오', google: 'Google' };
function socialErrorMessage(hash) {
  const query = new URLSearchParams(hash.split('?')[1] || '');
  const code = query.get('socialError');
  if (!code) return '';
  if (code === 'EMAIL_IN_USE') {
    const method = METHOD_LABEL[query.get('method')];
    return method ? `이미 ${method}(으)로 가입된 이메일입니다. ${method} 로그인을 이용해 주세요.` : '이미 가입된 이메일입니다.';
  }
  return SOCIAL_ERRORS[code] || '소셜 로그인에 실패했습니다.';
}

// 로그인 화면의 상태와 이벤트 처리만 담당합니다. (화면 마크업은 LoginPage.jsx 그대로)
export default function useLoginPage() {
  const [message, setMessage] = useState(() => socialErrorMessage(window.location.hash));
  const [isLoginLoading, setIsLoginLoading] = useState(false);
  const [isGuestLoading, setIsGuestLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (isLoginLoading || isGuestLoading) return;
    const form = new FormData(event.currentTarget);
    setMessage('');
    setIsLoginLoading(true);
    try {
      await login({ email: String(form.get('email') || ''), password: String(form.get('password') || '') });
      await sessionStore.refresh();
      const current = sessionStore.getSnapshot();
      if (!current.user) throw new Error('로그인 상태를 확인하지 못했습니다. 다시 시도해 주세요.');
      loginNotice.show(`${current.user.displayName}님, 환영합니다.`);
      window.location.hash = loginNavigation.consume(current.user);
      window.scrollTo(0, 0);
    } catch (error) {
      setMessage(error.message);
    } finally { setIsLoginLoading(false); }
  }

  async function loginAsGuest() {
    if (isLoginLoading || isGuestLoading) return;
    setMessage('');
    setIsGuestLoading(true);
    try {
      await guestLogin();
      await sessionStore.refresh();
      const current = sessionStore.getSnapshot();
      if (!current.user) throw new Error('게스트 체험 세션을 확인하지 못했습니다. 다시 시도해 주세요.');
      loginNotice.show('게스트 체험 모드로 로그인했습니다. 주요 기능을 자유롭게 둘러보세요.');
      window.location.hash = loginNavigation.consume(current.user);
      window.scrollTo(0, 0);
    } catch (error) {
      setMessage(error.message || '게스트 체험 로그인을 처리하지 못했습니다.');
    } finally {
      setIsGuestLoading(false);
    }
  }

  function findPassword() {
    window.location.hash = '/forgot-password';
    window.scrollTo(0, 0);
  }

  return {
    message,
    isLoginLoading,
    isGuestLoading,
    submit,
    loginAsGuest,
    findPassword,
  };
}
