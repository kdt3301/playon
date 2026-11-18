import { useEffect } from 'react';
import useSession from '../Hooks/useSession.js';
import { roleOf } from '../Utils/roles.js';
import { loginNavigation } from '../Services/loginNavigation.js';

export default function MemberAccess({ children,allowOperator=false }) {
  const { status, user } = useSession();
  useEffect(() => {
    const hash = window.location.hash;
    if (status !== 'loading' && !user && (hash.startsWith('#/mypage') || hash === '#/center-register')){loginNavigation.remember(hash);window.location.replace('#/login');}
  }, [status, user]);
  // UI 접근 제어일 뿐입니다. 실제 개인정보/예약 조회 권한은 서버에서 검증해야 합니다.
  if (status === 'loading') return <p className="portal-panel" role="status">회원 정보를 확인하고 있습니다.</p>;
  if (!user) return <p className="portal-panel" role="status">로그인이 필요합니다. <a href="#/login">로그인 페이지로 이동</a></p>;
  if (roleOf(user) !== 'USER' && !(allowOperator&&roleOf(user)==='CENTER_OPERATOR')) return <p className="portal-panel">{allowOperator?'일반 회원과 센터 운영자 전용 페이지입니다.':'일반 회원 전용 페이지입니다.'} <a href="#/main">홈으로 이동</a></p>;
  return children;
}
