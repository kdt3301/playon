import PortalLayout from './PortalLayout.jsx';
import './InfoPageLayout.css';

export default function InfoPageLayout({ title, eyebrow, active, className = '', children }) {
  return <PortalLayout active={active}><main className={`portal-content info-page ${className}`}>
    <a className="portal-back" href="#/main">← 홈</a>
    <div className="info-page-heading"><p>{eyebrow}</p><h1>{title}</h1></div>
    {children}
  </main></PortalLayout>;
}
