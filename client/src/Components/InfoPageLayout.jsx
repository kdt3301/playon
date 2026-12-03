import PortalLayout from './PortalLayout.jsx';
import BackButton from './BackButton.jsx';
import './InfoPageLayout.css';

export default function InfoPageLayout({ title, eyebrow, active, className = '', children }) {
  return <PortalLayout active={active}><main className={`portal-content info-page ${className}`}>
    <BackButton fallbackHref="#/main" fallbackLabel="홈" />
    <div className="info-page-heading"><p>{eyebrow}</p><h1>{title}</h1></div>
    {children}
  </main></PortalLayout>;
}
