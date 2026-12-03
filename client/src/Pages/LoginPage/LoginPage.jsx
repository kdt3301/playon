import useLoginPage from '../../Hooks/useLoginPage.js';
import PlayonLogo from '../../Components/PlayonLogo.jsx';
import SocialLoginButtons from '../../Components/Auth/SocialLoginButtons.jsx';
import './LoginPage.css';

function Icon({ mail }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{mail ? <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></> : <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></>}</svg>;
}
export default function LoginPage({ onSignup }) {
  const { message, isLoginLoading, isGuestLoading, submit, loginAsGuest, findPassword } = useLoginPage();
  return <main className="login-page">
    <div className="arc arc-top" aria-hidden="true" /><div className="arc arc-bottom" aria-hidden="true" />
    <header><PlayonLogo light /></header>
    <div className="login-layout">
      <section className="intro" aria-label="PLAYON 소개"><p className="eyebrow">BOOK · TRAIN · PLAY</p><h1>Play Sports.<br /><span>Anytime, Anywhere.</span></h1><p className="intro-description">우리 동네 스포츠센터를 한곳에서.<br />수강신청부터 시설 예약까지, PLAYON에서 시작하세요.</p></section>
      <section className="login-card" aria-labelledby="login-title">
        <PlayonLogo /><div className="welcome"><p className="eyebrow">WELCOME BACK</p><h2 id="login-title">다시 만나 반가워요.</h2><p>로그인하고 오늘의 스포츠를 시작하세요.</p></div>
        <form onSubmit={submit}>
          <label htmlFor="email">이메일</label><div className="input-wrap"><Icon mail /><input id="email" name="email" type="email" placeholder="you@example.com" autoComplete="email" required /></div>
          <div className="password-label"><label htmlFor="password">비밀번호</label><button className="text-button" type="button" onClick={findPassword}>비밀번호 찾기</button></div>
          <div className="input-wrap"><Icon /><input id="password" name="password" type="password" placeholder="비밀번호를 입력하세요" autoComplete="current-password" required /></div>
          <button className="login-button" type="submit" disabled={isLoginLoading}>
            {isLoginLoading ? '로그인 중...' : '로그인'}
            {!isLoginLoading && <span aria-hidden="true">→</span>}
          </button>
        </form>
        <div className="divider"><span>또는</span></div>
        <button className="signup-button" type="button" onClick={onSignup} disabled={isLoginLoading || isGuestLoading}>새 계정 만들기</button>
        <button className="guest-login-button" type="button" onClick={() => void loginAsGuest()} disabled={isGuestLoading}>
          {isGuestLoading ? '게스트 체험 준비 중...' : '원클릭 게스트 체험 로그인'}
        </button>
        {message && <p className="form-message" role="status">{message}</p>}
        <SocialLoginButtons />
        <p className="terms">계속하면 <strong>이용약관</strong> 및 <strong>개인정보처리방침</strong>에 동의하는 것으로 간주됩니다.</p>
      </section>
    </div>
  </main>;
}

