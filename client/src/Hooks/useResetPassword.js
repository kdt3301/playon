import { MOCK_MODE } from '../Services/apiClient.js';
import { useEffect, useRef, useState } from 'react';
import { validatePasswordResetToken, resetPassword } from '../Services/accountRecoveryApi.js';
import { readResetToken, validateNewPassword } from '../Utils/accountRecovery.js';
export default function useResetPassword() {
  const [tokenStatus, setTokenStatus] = useState('checking');
  const [simulated, setSimulated] = useState(false);
  const [values, setValues] = useState({ password: '', confirmation: '' });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const lock = useRef(false);
  const version = useRef({ generation: 0 });
  useEffect(() => {
    let active = true;
    const lifecycle = version.current;
    Promise.resolve().then(async () => {
      if (!active) return;
      let token;
      try { token = readResetToken(window.location.hash); }
      catch { if (active) setTokenStatus('invalid'); return; }
      if (!token) { if (active) setTokenStatus('missing'); return; }
      try {
        const result = await validatePasswordResetToken({ token });
        if (active) setTokenStatus(['valid', 'invalid', 'expired'].includes(result) ? result : 'unavailable');
      } catch { if (active) setTokenStatus('unavailable'); }
    });
    return () => { active = false; lifecycle.generation++; };
  }, []);
  function change(event) {
    const { name, value } = event.target;
    setValues(previous => ({ ...previous, [name]: value }));
    setErrors({}); setMessage('');
  }
  async function submit(event) {
    event.preventDefault();
    if (lock.current || (!simulated && tokenStatus !== 'valid')) return;
    const errors = validateNewPassword(values.password, values.confirmation);
    setErrors(errors); setMessage('');
    if (Object.keys(errors).length) return;
    if (simulated) {
      setValues({ password: '', confirmation: '' });
      setMessage('입력값을 확인했습니다. 비밀번호는 변경되지 않았습니다.');
      return;
    }
    lock.current = true; setPending(true);
    const request = ++version.current.generation;
    try {
      const token = readResetToken(window.location.hash);
      if (!token) { setTokenStatus('missing'); return; }
      await resetPassword({ token, password: values.password });
      if (request === version.current.generation) {
        setTokenStatus('completed');
        // 실제 어댑터가 성공을 확인한 경우에만 완료 상태로 전환합니다. 자동 로그인하지 않습니다.
        window.history.replaceState(null, '', window.location.pathname + window.location.search + '#/reset-password');
      }
    } catch {
      if (request === version.current.generation) setMessage('비밀번호를 변경하지 못했습니다. 새 재설정 링크를 요청해 주세요.');
    } finally {
      if (request === version.current.generation) { setValues({ password: '', confirmation: '' }); lock.current = false; setPending(false); }
    }
  }
  return { tokenStatus, simulated, values, errors, message, pending, change, submit, preview: () => { if (MOCK_MODE) { setSimulated(true); setMessage(''); } } };
}
