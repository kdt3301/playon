import { useSyncExternalStore } from 'react';
import { loginNotice } from '../Services/loginNavigation.js';
import Toast from './Toast/Toast.jsx';
export default function LoginSuccessToast(){const notification=useSyncExternalStore(loginNotice.subscribe,loginNotice.getSnapshot,loginNotice.getServerSnapshot);return <Toast notification={notification} onClose={loginNotice.close} />;}
