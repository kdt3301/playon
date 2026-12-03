import { MOCK_MODE } from '../Services/apiClient.js';
import { useEffect, useRef, useState } from 'react';
import { requestPasswordResetEmail } from '../Services/accountRecoveryApi.js';
import { ApiNotConnectedError } from '../Services/apiConnection.js';
import { validateResetEmail } from '../Utils/accountRecovery.js';
export default function useForgotPassword() {
  const [email, setEmail] = useState('');
  const [stage, setStage] = useState('email');
  const [simulated, setSimulated] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const lock = useRef(false);
  const version = useRef(0);
  useEffect(() => () => { version.current++; }, []);
  async function submit(event) {
    event.preventDefault();
    if (lock.current) return;
    const error = validateResetEmail(email);
    setError(error);
    if (error) return;
    lock.current = true; setPending(true);
    const request = ++version.current;
    try {
      await requestPasswordResetEmail({ email: email.trim() });
      if (request === version.current) { setSimulated(false); setStage('notice'); }
    } catch (error) {
      if (request !== version.current) return;
      if (MOCK_MODE && error instanceof ApiNotConnectedError) { setSimulated(true); setStage('notice'); }
      else setError('재설정 요청을 처리할 수 없습니다. 잠시 후 다시 시도해 주세요.');
    } finally { if (request === version.current) { lock.current = false; setPending(false); } }
  }
  return { email, setEmail, stage, simulated, error, pending, submit, recheck: () => { setStage('email'); setError(''); } };
}
