import PlayonLogo from '../PlayonLogo.jsx';
import '../../Pages/LoginPage/LoginPage.css';
import './AuthRecoveryLayout.css';
export default function AuthRecoveryLayout({ title, eyebrow, description, children }) {
  return <main className="login-page auth-recovery-page"><div className="arc arc-top" aria-hidden="true" /><div className="arc arc-bottom" aria-hidden="true" /><header><PlayonLogo light /></header><div className="login-layout"><section className="intro" aria-label="PLAYON 소개"><p className="eyebrow">BOOK · TRAIN · PLAY</p><h1>Play Sports.<br /><span>Anytime, Anywhere.</span></h1><p className="intro-description">우리 동네 스포츠센터를 한곳에서.<br />수강신청부터 시설 예약까지, PLAYON에서 시작하세요.</p></section><section className="login-card" aria-labelledby="recovery-title"><PlayonLogo /><div className="welcome"><p className="eyebrow">{eyebrow}</p><h2 id="recovery-title">{title}</h2><p>{description}</p></div>{children}</section></div></main>;
}
