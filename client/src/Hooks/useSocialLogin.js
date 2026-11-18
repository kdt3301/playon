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
      await startSocialLogin({ provider });
      if (request === version.current) setMessage('소셜 로그인 연동 준비 중입니다. 현재 로그인 상태는 변경되지 않았습니다.');
    } catch {
      if (request === version.current) setMessage('소셜 로그인 연동 준비 중입니다. 현재 로그인 상태는 변경되지 않았습니다.');
    } finally { if (request === version.current) { lock.current = false; setPending(false); } }
  }
  return { pending, message, start };
}
