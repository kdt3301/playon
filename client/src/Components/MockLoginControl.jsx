import { MOCK_MODE } from '../Services/apiClient.js';
import { useState } from 'react';
import useSession from '../Hooks/useSession.js';
import { loginNavigation,loginNotice } from '../Services/loginNavigation.js';
import { sessionStore } from '../Services/sessionStore.js';
import './MockLoginControl.css';
export default function MockLoginControl() {
  const { loginMock, loginMockAdmin,loginMockOperator } = useSession();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  if (!MOCK_MODE) return null;
  async function enter(admin=false,operator=false) {
    setPending(true); setError('');
    try { await (operator?loginMockOperator():admin?loginMockAdmin():loginMock());const current=sessionStore.getSnapshot();if(!current.user||current.source!=='mock')throw new Error('로그인 상태를 확인하지 못했습니다. 다시 시도해 주세요.');loginNotice.show('계정이 선택되었습니다.');window.location.hash=loginNavigation.consume(current.user);window.scrollTo(0,0); }
    catch (error) { setError(error.message); }
    finally { setPending(false); }
  }
  return <aside className="mock-login-control"><strong>계정 선택</strong><button type="button" onClick={()=>enter()} disabled={pending}>{pending ? '전환 중' : '일반 회원으로 시작'}</button><button type="button" onClick={()=>enter(true)} disabled={pending}>홈페이지 관리자로 시작</button><button type="button" onClick={()=>enter(false,true)} disabled={pending}>센터 운영자로 시작</button>{error && <p role="alert">{error}</p>}</aside>;
}
