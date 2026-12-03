import { MOCK_MODE } from '../../Services/apiClient.js';
import AuthRecoveryLayout from '../../Components/Auth/AuthRecoveryLayout.jsx';
import AuthPasswordInput from '../../Components/Auth/AuthPasswordInput.jsx';
import useResetPassword from '../../Hooks/useResetPassword.js';
import './ResetPasswordPage.css';
const tokenMessages = {
  checking: '재설정 링크를 확인하고 있습니다.',
  missing: '재설정 토큰이 없습니다. 이메일로 받은 링크를 사용하거나 재설정 링크를 다시 요청해 주세요.',
  invalid: '유효하지 않은 재설정 링크입니다. 새 링크를 요청해 주세요.',
  expired: '재설정 링크가 만료되었습니다. 새 링크를 요청해 주세요.',
  unavailable: MOCK_MODE?'재설정 링크를 확인할 수 없습니다. 현재 비밀번호 변경은 제공되지 않습니다.':'재설정 링크를 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.',
  valid: '재설정 링크를 확인했습니다. 새 비밀번호를 입력해 주세요.',
  completed: '비밀번호 변경 요청이 완료되었습니다. 새 비밀번호로 로그인해 주세요.',
};
export default function ResetPasswordPage() {
  const reset = useResetPassword();
  const allowed = reset.simulated || reset.tokenStatus === 'valid';
  return <><meta name="referrer" content="no-referrer" /><AuthRecoveryLayout title="새 비밀번호 설정" eyebrow="SET A NEW PASSWORD" description="사용할 새 비밀번호를 입력해 주세요.">
    <p className="recovery-note" role="status">{tokenMessages[reset.tokenStatus]}</p>
    {reset.tokenStatus !== 'completed' && <>
      {MOCK_MODE && !reset.simulated && reset.tokenStatus !== 'valid' && <button className="signup-button reset-password-preview" type="button" onClick={reset.preview}>입력 화면 보기</button>}
      {reset.simulated && <p className="recovery-note">입력 확인 화면입니다. 비밀번호는 저장되거나 변경되지 않습니다.</p>}
      <form onSubmit={reset.submit} noValidate aria-busy={reset.pending}>
        <AuthPasswordInput id="new-password" name="password" label="새 비밀번호" value={reset.values.password} onChange={reset.change} error={reset.errors.password} disabled={!allowed || reset.pending} />
        <AuthPasswordInput id="confirm-new-password" name="confirmation" label="새 비밀번호 확인" value={reset.values.confirmation} onChange={reset.change} error={reset.errors.confirmation} disabled={!allowed || reset.pending} />
        <button className="login-button" type="submit" disabled={!allowed || reset.pending}>{reset.pending ? '처리 중' : reset.simulated ? '입력값 확인' : '새 비밀번호 설정'}</button>
      </form>
    </>}
    {reset.message && <p className="form-message" role="status">{reset.message}</p>}
    <a className="recovery-back" href="#/forgot-password">재설정 링크 다시 요청하기</a><a className="recovery-back" href="#/login">로그인 화면으로 돌아가기</a>
  </AuthRecoveryLayout></>;
}
