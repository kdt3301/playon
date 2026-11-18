const paths = {
  pin: <><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 2v6m10-6v6M3 11h18m-13 4h1m5 0h1m-7 3h1m5 0h1" /></>,
  court: <><rect x="2" y="4" width="20" height="16" rx="1" /><path d="M12 4v16M2 8a4 4 0 0 1 0 8m20-8a4 4 0 0 0 0 8" /><circle cx="12" cy="12" r="2" /></>,
  check: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 2v6m10-6v6m-9 8 3 3 6-7" /></>,
  tag: <><path d="m3 12 9-9h9v9l-9 9Z" /><circle cx="16" cy="8" r="1.5" /><path d="m8 13 3 3 3-3" /></>,
  user: <><circle cx="11" cy="7" r="4" /><path d="M3 22v-3a6 6 0 0 1 6-6h4m5 1v8m-4-4h8" /></>,
  link: <><path d="m10 14 4-4m-6 6-2 2a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0m2 2 2-2a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0" transform="translate(1 0)" /></>,
  notice: <><path d="M3 9v6h5l11 5V4L8 9Zm5 6 2 7H6l-2-7m18-7v8" /></>,
  bell: <><path d="M4 18h16l-2-4V9a6 6 0 0 0-12 0v5Zm6 3h4" /></>,
};
export default function PortalIcon({ name, ...props }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{paths[name] || paths.calendar}</svg>;
}
