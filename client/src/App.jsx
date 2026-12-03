import { useSyncExternalStore } from 'react';
import LoginPage from './Pages/LoginPage/LoginPage.jsx';
import SignupPage from './Pages/SignupPage/SignupPage.jsx';
import MainPage from './Pages/MainPage/MainPage.jsx';
import ProgramPage from './Pages/ProgramPage/ProgramPage.jsx';
import ReservationPage from './Pages/ReservationPage/ReservationPage.jsx';
import NoticePage from './Pages/NoticePage/NoticePage.jsx';
import NoticeWritePage from './Pages/NoticePage/NoticeWritePage.jsx';
import AdminPage from './Pages/AdminPage/AdminPage.jsx';
import ServicePage from './Pages/ServicePage/ServicePage.jsx';
import CenterIntroPage from './Pages/CenterIntroPage/CenterIntroPage.jsx';
import PrivacyPolicyPage from './Pages/PrivacyPolicyPage/PrivacyPolicyPage.jsx';
import CustomerSupportPage from './Pages/CustomerSupportPage/CustomerSupportPage.jsx';
import LocationPage from './Pages/LocationPage/LocationPage.jsx';
import TermsPage from './Pages/TermsPage/TermsPage.jsx';
import MyPage from './Pages/MyPage/MyPage.jsx';
import ForgotPasswordPage from './Pages/ForgotPasswordPage/ForgotPasswordPage.jsx';
import ResetPasswordPage from './Pages/ResetPasswordPage/ResetPasswordPage.jsx';
import CenterRegistrationPage from './Pages/CenterRegistrationPage/CenterRegistrationPage.jsx';
import CenterDetailPage from './Pages/CenterDetailPage/CenterDetailPage.jsx';
import DevCenterReviewPage from './Pages/DevCenterReviewPage/DevCenterReviewPage.jsx';
import MockLoginControl from './Components/MockLoginControl.jsx';
import AdminAccess from './Components/AdminAccess.jsx';
import FacilityPage from './Pages/FacilityPage/FacilityPage.jsx';
import SchedulePage from './Pages/SchedulePage/SchedulePage.jsx';
import { resolveRoute } from './Services/routeUtils.js';
import { initNavigationHistory } from './Services/navigationHistory.js';
import { MOCK_MODE } from './Services/apiClient.js';

initNavigationHistory();

function subscribe(callback) {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}
const getHash = () => window.location.hash;
const getServerHash = () => '#/login';

export default function App() {
  const hash = useSyncExternalStore(subscribe, getHash, getServerHash);
  const route = resolveRoute(hash);
  function navigate(next) {
    window.location.hash = `/${next}`;
    window.scrollTo(0, 0);
  }
  switch (route.page) {
    case 'login': return <><LoginPage onSignup={() => navigate('signup')} />{MOCK_MODE && <MockLoginControl />}</>;
    case 'signup': return <SignupPage onLogin={() => navigate('login')} />;
    case 'forgot-password': return <ForgotPasswordPage />;
    case 'reset-password': return <ResetPasswordPage key={hash} />;
    case 'main': return <MainPage />;
    case 'mypage': return <MyPage key="mypage" initialView="activity" />;
    case 'operator': return <MyPage key="operator" initialView="operator" />;
    case 'member-profile': return <MyPage profileOnly />;
    case 'center-intro': return <CenterIntroPage tab={route.tab} />;
    case 'center-register': return <CenterRegistrationPage />;
    case 'center-detail': return <CenterDetailPage key={route.id} id={route.id} />;
    case 'dev-center-review': return MOCK_MODE && import.meta.env.VITE_ENABLE_CENTER_REVIEW_TOOLS === 'true' ? <AdminAccess><DevCenterReviewPage /></AdminAccess> : <ServicePage service="missing" />;
    case 'privacy': return <PrivacyPolicyPage />;
    case 'support': return <CustomerSupportPage />;
    case 'location': return <LocationPage />;
    case 'terms': return <TermsPage />;
    case 'programs': return <ProgramPage key={hash} id={route.id} />;
    case 'facilities': return <FacilityPage key={hash} id={route.id} />;
    case 'schedules': return <SchedulePage />;
    case 'reservations': return <ReservationPage key={hash} id={route.id} />;
    case 'notices': return <NoticePage key={hash} id={route.id} />;
    case 'notice-write': return <NoticeWritePage key={hash} id={route.id} />;
    case 'admin': return <AdminPage key={hash} section={route.section} />;
    default: return <ServicePage key={hash} service={route.page} />;
  }
}
