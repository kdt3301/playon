import { useState } from 'react';
import PortalIcon from './PortalIcon.jsx';
import { memberDestination, roleOf } from '../Utils/roles.js';
import { loginNotice } from '../Services/loginNavigation.js';
import { guestLogin } from '../Services/authApi.js';
import { sessionStore } from '../Services/sessionStore.js';
import { centerApplicationStore } from '../Services/centerApplicationApi.js';
import { MOCK_MODE } from '../Services/apiClient.js';
import './MemberMenu.css';

export default function MemberMenu({ user, logout }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function signOut(nextHash = '/main') {
    setPending(true);
    setError('');
    try {
      await logout();
      void centerApplicationStore.reload?.();
      loginNotice.close();
      window.location.hash = nextHash;
      window.scrollTo(0, 0);
    } catch {
      setError('로그아웃하지 못했습니다. 다시 시도해 주세요.');
    } finally {
      setPending(false);
    }
  }

  async function startGuest() {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      await guestLogin();
      await sessionStore.refresh();
      loginNotice.show('게스트 체험 모드로 로그인했습니다.');
    } catch {
      setError('게스트 체험을 시작하지 못했습니다.');
    } finally {
      setPending(false);
    }
  }

  if (!user) {
    return (
      <div className="member-menu is-logged-out">
        {!MOCK_MODE && (
          <button
            type="button"
            className="member-guest-start-btn"
            onClick={() => void startGuest()}
            disabled={pending}
          >
            {pending ? '준비 중' : '게스트 체험'}
          </button>
        )}
        <a className="member-login-link" href="#/login" aria-label="로그인">
          <PortalIcon name="user" />
          <span>로그인</span>
        </a>
        {error && <span className="member-menu-error" role="alert">{error}</span>}
      </div>
    );
  }

  const isAdmin = roleOf(user) === 'ADMIN';
  const isGuest = Boolean(user.isGuest);
  const destination = memberDestination(user);

  if (isGuest) {
    return (
      <div className="member-menu is-guest">
        <span className="member-guest-badge" role="status">게스트 체험</span>
        <a className="member-mypage-btn" href={destination.href} aria-label="마이페이지" title="마이페이지">
          <PortalIcon name="user" />
          <span>마이페이지</span>
        </a>
        <button
          type="button"
          className="member-guest-switch-btn"
          onClick={() => void signOut('/login')}
          disabled={pending}
        >
          일반 로그인
        </button>
        <button type="button" onClick={() => void signOut('/main')} disabled={pending}>
          {pending ? '처리 중' : '로그아웃'}
        </button>
        {error && <span className="member-menu-error" role="alert">{error}</span>}
      </div>
    );
  }

  return (
    <div className={`member-menu${isAdmin ? ' is-admin' : ''}`}>
      {isAdmin ? (
        <>
          <a className="member-page-icon" href={destination.href} aria-label={destination.label} title={destination.label}>
            <PortalIcon name="user" />
          </a>
          <a className="member-name-link" href={destination.href} title={destination.label}>
            <span>{user.displayName || '관리자'}</span>
          </a>
        </>
      ) : (
        <>
          <a className="member-mypage-btn" href={destination.href} aria-label="마이페이지" title="마이페이지">
            <PortalIcon name="user" />
            <span>마이페이지</span>
          </a>
          <a className="member-name-link" href={destination.href} title="마이페이지">
            <span>{user.displayName || '회원'}</span>
          </a>
        </>
      )}
      <button type="button" onClick={() => void signOut('/main')} disabled={pending}>
        {pending ? '처리 중' : '로그아웃'}
      </button>
      {error && <span className="member-menu-error" role="alert">{error}</span>}
    </div>
  );
}
