// API 역할 표기 확정 전 기존 소문자 역할과 요청된 역할 명칭을 함께 해석합니다.
export const roleOf = user => ({ member:'USER', user:'USER', admin:'ADMIN', center_operator:'CENTER_OPERATOR', operator:'CENTER_OPERATOR' }[typeof user?.role==='string'?user.role.toLowerCase():''] || null);
export const isAdminSession = state => roleOf(state.user)==='ADMIN' && (state.source==='server' || (state.source==='mock' && state.user?.isMock===true));
export const roleLabel = user => ({USER:'일반 회원',CENTER_OPERATOR:'센터 운영자',ADMIN:'홈페이지 관리자'}[roleOf(user)] || '미확인');
export const memberDestination=user=>roleOf(user)==='ADMIN'?{href:'#/admin',label:'관리자 대시보드'}:roleOf(user)==='CENTER_OPERATOR'?{href:'#/operator',label:'센터 운영자 화면'}:{href:'#/mypage',label:'마이페이지'};
