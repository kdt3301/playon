import { useState } from 'react';

// 로그인 화면의 상태와 이벤트 처리만 담당합니다.
// 추후 인증 API 연동은 이 훅에 추가하고 화면 마크업은 유지할 수 있습니다.
export default function useLoginPage() {
  const [message, setMessage] = useState('');

  function submit(event) {
    event.preventDefault();
    setMessage('이메일 로그인을 현재 이용할 수 없습니다.');
  }

  function findPassword() {
    window.location.hash = '/forgot-password';
    window.scrollTo(0, 0);
  }


  return { message, submit, findPassword };
}
