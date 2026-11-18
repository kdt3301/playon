import useSession from '../Hooks/useSession.js';
import QueryState from './QueryState.jsx';
import { loginNavigation } from '../Services/loginNavigation.js';

export default function AdminAccess({ children }) {
  const session = useSession();
  // 보안 경계가 아닙니다. 모든 관리자 조회/변경 API는 서버에서 권한을 재검증해야 합니다.
  if (session.status === 'loading') return <QueryState query={session} pendingText="관리자 권한을 확인하고 있습니다." emptyText="관리자 권한이 필요합니다.">{() => null}</QueryState>;
  if (!session.isAdmin) return <div className="portal-panel"><h2>관리자 권한이 필요합니다.</h2><p>인증된 관리자만 접근할 수 있습니다.</p><a className="portal-button" href="#/login" onClick={()=>loginNavigation.remember(window.location.hash)}>로그인</a></div>;
  return children;
}
