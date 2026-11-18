import { useState } from 'react';
import { checkUsernameAvailability, signup } from '../Services/authApi.js';
import { initialSignupValues, validateSignup } from '../Services/signupValidation.js';

export default function useSignupPage() {
  const [values, setValues] = useState({ ...initialSignupValues });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [usernameMessage, setUsernameMessage] = useState('');
  const [pending, setPending] = useState(false);

  function change(event) {
    const { name, value, type, checked } = event.target;
    setValues(previous => ({ ...previous, [name]: type === 'checkbox' ? checked : value }));
    setErrors(previous => ({ ...previous, [name]: undefined }));
    setMessage('');
    if (name === 'username') setUsernameMessage('');
  }

  async function checkUsername() {
    const error = validateSignup(values).username;
    if (error) {
      setErrors(previous => ({ ...previous, username: error }));
      return;
    }
    setUsernameMessage('');
    setPending(true);
    try {
      // TODO: 중복 확인 응답 규격 확정 후 현재 아이디에 대한 확인 상태를 관리합니다.
      await checkUsernameAvailability(values.username);
    } catch (error) {
      setUsernameMessage(error.message);
    } finally { setPending(false); }
  }

  async function submit(event) {
    event.preventDefault();
    const nextErrors = validateSignup(values);
    setErrors(nextErrors);
    setMessage('');
    if (Object.keys(nextErrors).length) return;
    setPending(true);
    try {
      // TODO: 서버 스키마에 맞춰 payload를 정의하고 중복 확인 상태 및 가입 결과를 처리합니다.
      await signup(values);
    } catch (error) {
      setMessage(error.message);
    } finally { setPending(false); }
  }

  return { values, errors, message, usernameMessage, pending, change, checkUsername, submit };
}
