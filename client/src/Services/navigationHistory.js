// SPA 해시 라우팅 기반 인앱 방문 이력 및 뒤로가기·탭 복원 관리
const MAX_HISTORY = 50;

function normalizeHash(raw) {
  if (typeof raw !== 'string' || !raw) return '#/login';
  const cleaned = raw.split('?')[0].replace(/\/$/, '');
  if (!cleaned || cleaned === '#') return '#/login';
  return cleaned.startsWith('#') ? cleaned : `#${cleaned.startsWith('/') ? '' : '/'}${cleaned}`;
}

export function labelForHash(hash) {
  if (!hash) return '';
  const path = normalizeHash(hash).replace(/^#\/?/, '');
  const exact = {
    main: '홈',
    centers: '센터 찾기/등록',
    programs: '수강신청',
    facilities: '시설 대관',
    schedules: '센터 일정',
    reservations: '나의 예약 현황',
    notices: '공지사항',
    mypage: '마이페이지',
    'mypage/profile': '회원정보 관리',
    operator: '내 센터 관리',
    'center-register': '내 센터 등록',
    admin: '관리자 대시보드',
    'admin/applications': '승인 관리',
    'admin/centers': '스포츠센터 관리',
    'admin/members': '회원 관리',
    'admin/notices': '공지사항 관리',
    'admin/inquiries': '문의 관리',
    'admin/content': '콘텐츠 관리',
    'admin/programs': '콘텐츠 관리',
    'admin/facilities': '콘텐츠 관리',
    guide: '이용 안내',
    support: '고객센터',
    events: '할인/혜택',
    'center-intro': '센터 소개',
  };
  if (exact[path]) return exact[path];
  if (path.startsWith('center-intro/')) return '센터 소개';
  if (path.startsWith('centers/')) return '센터 상세';
  if (path.startsWith('programs/')) return '프로그램 상세';
  if (path.startsWith('facilities/')) return '시설 상세';
  if (path.startsWith('notices/')) return '공지사항 상세';
  if (path.startsWith('reservations/')) return '예약 상세';
  return '';
}

const initialHash = typeof window !== 'undefined' ? normalizeHash(window.location.hash) : '#/login';
const stack = [initialHash];
const viewStates = new Map();
const listeners = new Set();

let pendingBack = false;
let lastNavWasBack = false;
let snapshot = buildSnapshot();
let initialized = false;

function buildSnapshot() {
  const previousHash = stack.length > 1 ? stack[stack.length - 2] : null;
  return {
    currentHash: stack[stack.length - 1] || '#/main',
    previousHash,
    previousLabel: previousHash ? labelForHash(previousHash) : '',
    canGoBack: stack.length > 1,
  };
}

function publish() {
  snapshot = buildSnapshot();
  listeners.forEach(listener => listener());
}

function handleHashChange() {
  const next = normalizeHash(window.location.hash);
  const current = stack[stack.length - 1];
  if (pendingBack) {
    pendingBack = false;
    lastNavWasBack = true;
    if (stack.length > 1) stack.pop();
    if (stack[stack.length - 1] !== next) stack[stack.length - 1] = next;
    publish();
    return;
  }
  if (next === current) return;
  if (stack.length >= 2 && stack[stack.length - 2] === next) {
    // 브라우저 기본 뒤로가기 버튼으로 복귀한 경우
    stack.pop();
    lastNavWasBack = true;
  } else {
    stack.push(next);
    if (stack.length > MAX_HISTORY) stack.shift();
    lastNavWasBack = false;
  }
  publish();
}

export function initNavigationHistory() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  const current = normalizeHash(window.location.hash);
  stack[0] = current;
  snapshot = buildSnapshot();
  window.addEventListener('hashchange', handleHashChange);
}

const SERVER_SNAPSHOT = Object.freeze({
  currentHash: '#/main',
  previousHash: null,
  previousLabel: '',
  canGoBack: false,
});

export const navigationHistory = {
  subscribe(listener) {
    initNavigationHistory();
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getSnapshot() {
    initNavigationHistory();
    return snapshot;
  },
  getServerSnapshot: () => SERVER_SNAPSHOT,
  goBack(fallbackHref = '#/main') {
    initNavigationHistory();
    if (stack.length > 1 && typeof window !== 'undefined' && window.history.length > 1) {
      pendingBack = true;
      lastNavWasBack = true;
      window.history.back();
      return;
    }
    const target = fallbackHref.startsWith('#') ? fallbackHref : `#${fallbackHref.startsWith('/') ? '' : '/'}${fallbackHref}`;
    lastNavWasBack = false;
    window.location.hash = target.slice(1);
    window.scrollTo(0, 0);
  },
  isBackNavigation: () => lastNavWasBack,
  setViewState(key, value) {
    viewStates.set(key, value);
  },
  getViewState(key, fallback) {
    return viewStates.has(key) ? viewStates.get(key) : fallback;
  },
};
