import PlayonLogo from '../PlayonLogo.jsx';
import './Footer.css';

const links = [['center-intro', '센터 소개'], ['terms', '이용약관'], ['privacy', '개인정보 처리방침'], ['support', '고객센터'], ['center-intro/location', '찾아오시는 길']];
export default function Footer() {
  return <footer className="portal-footer">
    <div className="footer-content">
      <div className="footer-brand"><PlayonLogo /><p>SPORTS PLATFORM</p></div>
      <div className="footer-details"><p><strong>서비스명: PLAYON</strong><span>대표자: 플레이온</span><span>고객센터: 000-0000-0000</span></p><address>주소: 경기도 안양시 만안구 양화로37번길 34</address><p>스포츠센터 통합 예약 플랫폼</p><p className="footer-example">현재 전화 상담은 제공되지 않습니다.</p></div>
      <nav className="footer-links" aria-label="푸터 메뉴">{links.map(([route, label]) => <a href={`#/${route}`} key={route}>{label}</a>)}</nav>
    </div>
    <div className="footer-bottom"><p>© 2026 PLAYON. All Rights Reserved.</p></div>
  </footer>;
}
