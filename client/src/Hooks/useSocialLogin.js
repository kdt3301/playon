import { useEffect, useRef, useState } from 'react';
import { startSocialLogin } from '../Services/accountRecoveryApi.js';
export default function useSocialLogin() {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const lock = useRef(false);
  const version = useRef(0);
  useEffect(() => () => { version.current++; }, []);
  async function start(provider) {
    if (lock.current) return;
    lock.current = true; setPending(true); setMessage('');
    const request = ++version.current;
    try {
      // 서버의 소셜 로그인 시작 주소로 이동 (페이지가 바뀌므로 버튼은 잠긴 상태로 둠)
      await startSocialLogin({ provider });
    } catch (error) {
      if (request === version.current) { setMessage(error.message || '소셜 로그인을 시작하지 못했습니다.'); lock.current = false; setPending(false); }
    }
  }
  return { pending, message, start };
}
