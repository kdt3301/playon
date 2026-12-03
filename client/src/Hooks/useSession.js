import { useEffect, useSyncExternalStore } from 'react';
import { sessionStore } from '../Services/sessionStore.js';
import { isAdminSession } from '../Utils/roles.js';
export default function useSession() {
  const state = useSyncExternalStore(sessionStore.subscribe, sessionStore.getSnapshot, sessionStore.getServerSnapshot);
  useEffect(() => { sessionStore.ensure(); }, []);
  return {
    ...state,
    isAdmin: isAdminSession(state),
    isGuest: Boolean(state.user?.isGuest),
    isMock: state.source === 'mock',
    reload: sessionStore.refresh,
    loginMock: sessionStore.loginMock,
    loginMockAdmin: sessionStore.loginMockAdmin,
    loginMockOperator: sessionStore.loginMockOperator,
    logout: sessionStore.logout,
  };
}
