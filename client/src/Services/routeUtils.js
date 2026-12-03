const simpleRoutes = new Set(['login', 'signup', 'main', 'programs', 'reservations', 'notices', 'admin', 'centers', 'facilities', 'schedules', 'events', 'guide', 'center-register', 'account-link', 'center-intro', 'terms', 'privacy', 'support', 'location']);
export function resolveRoute(hash) {
  const rawPath = hash.replace(/^#\/?/, '');
  // 토큰 자체는 경로 결과에 담지 않습니다. 재설정 화면에서만 요청 시 읽습니다.
  if (rawPath.split('?')[0] === 'reset-password') return { page: 'reset-password' };
  const path = rawPath.split('?')[0].replace(/\/$/, '') || 'login';
  if (path === 'location') return { page: 'center-intro', tab: 'location' };
  if (path.startsWith('center-intro/')) {
    const tab = path.slice('center-intro/'.length);
    if(tab==='guide')return {page:'center-intro',tab:'greeting'};
    return ['greeting','services','guide','location'].includes(tab) ? { page: 'center-intro', tab } : { page: 'missing' };
  }
  if (path === 'dev/center-review') return { page: 'dev-center-review' };
  if (path === 'forgot-password') return { page: 'forgot-password' };
  if (simpleRoutes.has(path)) return { page: path };
  if (path === 'mypage') return { page: 'mypage' };
  if (path === 'operator') return { page: 'operator' };
  if (path === 'mypage/profile') return { page: 'member-profile' };
  if (path === 'notices/write') return { page: 'notice-write' };
  if (/^admin\/(programs|centers|applications|members|notices|facilities|content|inquiries)$/.test(path)) return { page: 'admin', section: path.split('/')[1] };
  const match = /^(programs|reservations|notices|centers|facilities)\/([^/]+)(\/edit)?$/.exec(path);
  if (!match || (match[3] && match[1] !== 'notices')) return { page: 'missing' };
  try { return { page: match[3] ? 'notice-write' : match[1] === 'centers' ? 'center-detail' : match[1], id: decodeURIComponent(match[2]) }; }
  catch { return { page: 'missing' }; }
}
