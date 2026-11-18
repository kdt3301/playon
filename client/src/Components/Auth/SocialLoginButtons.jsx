import useSocialLogin from '../../Hooks/useSocialLogin.js';
import googleLogo from '../../Assets/Auth/GoogleLogo.png';
import kakaoSymbol from '../../Assets/Auth/KakaoSymbol.svg';
import './SocialLoginButtons.css';
export default function SocialLoginButtons() {
  const { pending, message, start } = useSocialLogin();
  return <section className="social-login-options" aria-label="소셜 로그인"><button className="social-login-button social-kakao" type="button" disabled={pending} onClick={() => start('kakao')}><img src={kakaoSymbol} alt="" /><span>카카오로 시작하기</span></button><button className="social-login-button social-google" type="button" disabled={pending} onClick={() => start('google')}><img src={googleLogo} alt="" /><span>Google로 시작하기</span></button>{message && <p className="social-login-message" role="status">{message}</p>}</section>;
}
