import logo from '../Assets/PlayonLogo.png';
import './PlayonLogo.css';

export default function PlayonLogo({ light = false }) {
  return (
    <a className={`playon-logo${light ? ' playon-logo-header' : ''}`} href="#/main" aria-label="PLAYON 메인 페이지로 이동">
      <img src={logo} alt="PLAYON SPORTS PLATFORM" />
    </a>
  );
}
