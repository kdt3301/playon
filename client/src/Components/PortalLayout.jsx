import PlayonLogo from './PlayonLogo.jsx';
import PortalIcon from './PortalIcon.jsx';
import { useEffect, useRef, useState } from 'react';
import useSession from '../Hooks/useSession.js';
import Footer from './Footer/Footer.jsx';
import MemberMenu from './MemberMenu.jsx';
import LoginSuccessToast from './LoginSuccessToast.jsx';
import './PortalLayout.css';

const nav = [['main', '홈'], ['centers', '센터 찾기/등록'], ['programs', '수강신청'], ['facilities', '시설 대관'], ['schedules', '센터 일정'], ['guide', '이용 안내'], ['center-intro', '센터 소개']];
export default function PortalLayout({ active = '', children }) {
  const { user, isAdmin, isGuest, logout } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const header = useRef(null);
  const toggle = useRef(null);
  const menu = useRef(null);
  useEffect(() => {
    if (!menuOpen) return;
    menu.current?.querySelector('a')?.focus();
    const close = () => setMenuOpen(false);
    const keydown = event => { if (event.key === 'Escape') { close(); toggle.current?.focus(); } };
    const outside = event => { if (!header.current?.contains(event.target)) close(); };
    const media = window.matchMedia('(max-width: 768px)');
    window.addEventListener('hashchange', close);
    document.addEventListener('keydown', keydown);
    document.addEventListener('pointerdown', outside);
    media.addEventListener('change', close);
    return () => { window.removeEventListener('hashchange', close); document.removeEventListener('keydown', keydown); document.removeEventListener('pointerdown', outside); media.removeEventListener('change', close); };
  }, [menuOpen]);
  return <div className="portal-shell">
    <header className={`portal-header${isAdmin?' has-admin-menu':''}`} ref={header} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false); }}>
      <PlayonLogo />
      <nav id="portal-navigation" className={`portal-nav${menuOpen ? ' is-open' : ''}`} ref={menu} aria-label="주요 메뉴" onClick={event => { if (event.target.closest('a')) setMenuOpen(false); }}>{nav.map(([route, label]) => <a key={route} href={`#/${route}`} className={active === route ? 'active' : ''} aria-current={active === route ? 'page' : undefined}>{label}</a>)}<div className="portal-mobile-account"><MemberMenu user={user} logout={logout} /></div></nav>
      <div className="portal-account"><a className="header-notice-link" href="#/notices" aria-label="공지사항" title="공지사항"><PortalIcon name="bell" /></a>{isAdmin && <a className="header-admin-btn" href="#/admin">관리자 대시보드</a>}<MemberMenu user={user} logout={logout} /></div>
      <button className="portal-menu-toggle" ref={toggle} type="button" aria-label={menuOpen ? '메뉴 닫기' : '메뉴 열기'} aria-expanded={menuOpen} aria-controls="portal-navigation" onClick={() => setMenuOpen(previous => !previous)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">{menuOpen ? <path d="m6 6 12 12M18 6 6 18" /> : <path d="M4 6h16M4 12h16M4 18h16" />}</svg></button>
    </header>
    <div className="portal-main">
      {isGuest && (
        <div className="portal-guest-strip" role="status">
          <div className="portal-guest-strip-inner">
            <span className="portal-guest-strip-badge">게스트 체험</span>
            <span>게스트 체험 모드입니다. 센터·내센터 등록이 가능하며, 로그아웃 시 등록한 데이터는 자동 삭제됩니다.</span>
          </div>
        </div>
      )}
      {children}
      <LoginSuccessToast />
    </div>
    <Footer />
  </div>;
}
