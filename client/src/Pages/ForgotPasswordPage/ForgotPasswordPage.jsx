import { MOCK_MODE } from '../../Services/apiClient.js';
import AuthRecoveryLayout from '../../Components/Auth/AuthRecoveryLayout.jsx';
import useForgotPassword from '../../Hooks/useForgotPassword.js';
import { genericResetNotice } from '../../Utils/accountRecovery.js';
import './ForgotPasswordPage.css';
export default function ForgotPasswordPage() {
  const recovery = useForgotPassword();
  const notice = recovery.stage === 'notice';
  return <AuthRecoveryLayout title={notice ? '이메일을 확인해 주세요' : '비밀번호 찾기'} eyebrow={notice ? 'CHECK YOUR EMAIL' : 'RESET YOUR PASSWORD'} description={notice ? '재설정 안내를 확인해 주세요.' : '가입한 이메일 주소를 입력해 주세요.'}>
    {notice ? <section className="forgot-password-notice" aria-label="이메일 발송 안내"><p className="forgot-password-generic" role="status">{recovery.simulated?'현재 재설정 메일을 발송할 수 없습니다.':genericResetNotice}</p><p>이메일 주소와 스팸 메일함을 확인해 주세요.</p>{recovery.simulated && <p className="recovery-note">메일은 발송되지 않았습니다.</p>}<button className="signup-button recovery-recheck" type="button" onClick={recovery.recheck}>이메일 다시 확인하기</button>{MOCK_MODE && <a className="recovery-dev-link" href="#/reset-password">새 비밀번호 화면 보기</a>}</section> : <form onSubmit={recovery.submit} noValidate aria-busy={recovery.pending}>
      <div className="recovery-field"><label htmlFor="reset-email">가입한 이메일</label><div className="input-wrap"><input id="reset-email" name="email" type="email" autoComplete="email" placeholder="you@example.com" value={recovery.email} onChange={event => { recovery.setEmail(event.target.value); }} required disabled={recovery.pending} aria-invalid={Boolean(recovery.error)} aria-describedby={recovery.error ? 'reset-email-error' : undefined} /></div>{recovery.error && <p id="reset-email-error" className="recovery-field-error" role="alert">{recovery.error}</p>}</div>
      {MOCK_MODE && <p className="recovery-note">현재 재설정 메일 발송은 제공되지 않습니다.</p>}
      <button className="login-button" type="submit" disabled={recovery.pending}>{recovery.pending ? '요청 중' : '비밀번호 재설정 링크 발송 요청'}</button>
    </form>}
    <a className="recovery-back" href="#/login">로그인 화면으로 돌아가기</a>
  </AuthRecoveryLayout>;
}
