import { useState } from 'react';
import PortalIcon from './PortalIcon.jsx';
import { memberDestination } from '../Utils/roles.js';
import { loginNotice } from '../Services/loginNavigation.js';
import './MemberMenu.css';
export default function MemberMenu({ user, logout }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function signOut() {
    setPending(true); setError('');
    try { await logout();loginNotice.close(); window.location.hash = '/main'; window.scrollTo(0, 0); }
    catch { setError('로그아웃하지 못했습니다. 다시 시도해 주세요.'); }
    finally { setPending(false); }
  }
  if (!user) return <a href="#/login" aria-label="로그인"><PortalIcon name="user" /><span>로그인</span></a>;
  const destination=memberDestination(user);
  return <div className="member-menu"><a className="member-page-icon" href={destination.href} aria-label={destination.label} title={destination.label}><PortalIcon name="user" /></a><a className="member-name-link" href={destination.href} title={destination.label}><span>{user.displayName || '회원 메뉴'}</span></a><button type="button" onClick={signOut} disabled={pending}>{pending ? '처리 중' : '로그아웃'}</button>{error && <span className="member-menu-error" role="alert">{error}</span>}</div>;
}
