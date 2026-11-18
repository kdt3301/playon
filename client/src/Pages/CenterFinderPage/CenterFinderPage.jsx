import { useState } from 'react';
import PortalLayout from '../../Components/PortalLayout.jsx';
import useSession from '../../Hooks/useSession.js';
import useNearbyCenters from '../../Hooks/useNearbyCenters.js';
import useCenterApplications from '../../Hooks/useCenterApplications.js';
import { filterCenters,centerSports } from '../../Utils/centerSearch.js';
import './CenterFinderPage.css';

export default function CenterFinderPage() {
  const session = useSession();
  // 로그아웃 또는 사용자 전환 시 하위 상태를 해제해 위치와 진행 중 요청을 폐기합니다.
  return <PortalLayout active="centers"><main className="portal-content center-directory">
    <a className="portal-back" href="#/main">← 홈</a><div className="portal-page-heading"><h1>센터 찾기</h1></div>
    <CenterDirectory key={session.user ? session.user.id || session.user.displayName || 'member' : 'guest'} user={session.user} sessionStatus={session.status} />
  </main></PortalLayout>;
}

export function CenterDirectory({ user, sessionStatus }) {
  const [search, setSearch] = useState('');
  const [sport, setSport] = useState('');
  const nearby = useNearbyCenters(user);
  const { approvedCenters } = useCenterApplications();
  const sports=centerSports(approvedCenters);
  const centers = filterCenters(approvedCenters, search, nearby.enabled ? nearby.position : null,sport);
  return <section className="portal-panel">
    
    <div className="center-directory-tools"><div className="center-directory-search"><label htmlFor="center-search">센터명 또는 지역 검색</label><input id="center-search" type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="예: 안양, 평촌, 수원" autoComplete="off" /></div>
      <div className="center-directory-sport"><label htmlFor="center-sport">운동 종목</label><select id="center-sport" value={sport} onChange={event=>setSport(event.target.value)}><option value="">전체</option>{sports.map(item=><option key={item} value={item}>{item}</option>)}{sport&&!sports.includes(sport)&&<option value={sport}>{sport} (현재 공개 센터 없음)</option>}</select></div>
      <div className="center-directory-nearby">{user ? <><label className="center-directory-toggle"><input type="checkbox" role="switch" checked={nearby.requested} onChange={event => nearby.toggle(event.target.checked)} aria-describedby="nearby-help" /><span className="center-directory-switch" aria-hidden="true" /><span>내 주변 10km 이내 센터만 보기</span></label><p id="nearby-help">켜면 위치 권한을 요청합니다. 위치는 저장·전송하지 않습니다.</p></> : <><p>내 주변 10km 검색은 로그인 후 이용할 수 있습니다.</p><a href="#/login">로그인</a>{sessionStatus === 'unavailable' && <small>현재 회원 여부를 확인할 수 없습니다.</small>}</>}</div>
    </div>
    {nearby.message && <p className={`center-directory-message${nearby.status === 'error' ? ' is-error' : ''}`} role="status">{nearby.message}</p>}
    <div className="center-directory-results"><p role="status">검색 결과 <strong>{centers.length}개</strong>{nearby.enabled && ' · 내 위치에서 직선거리 10km 이내 · 가까운 순'}</p>{search && <button type="button" onClick={() => setSearch('')}>검색어 지우기</button>}</div>
    {centers.length ? <div className="center-directory-grid">{centers.map(center => <article className="center-directory-card" key={center.id}>
      <div className="center-directory-card-top"><span className={`center-directory-status${center.status === '운영 중' ? ' is-open' : ''}`}>{center.status}</span></div>
      <h2>{center.name}</h2><p className="center-directory-region">{center.region}</p>
      <ul className="center-directory-sports" aria-label="운영 종목">{center.sports.map(sport => <li key={sport}>{sport}</li>)}</ul>
      {nearby.enabled && <p className="center-directory-distance">직선거리 {center.distanceKm.toFixed(2)} km</p>}
      <a className="center-directory-detail-link" href={`#/centers/${encodeURIComponent(center.id)}`} aria-label={`${center.name} 상세 보기`}>상세 보기</a>
    </article>)}</div> : <div className="center-directory-empty"><h2>검색 결과가 없습니다</h2><p>{nearby.enabled ? '검색어를 바꾸거나 10km 필터를 꺼서 다시 확인해 주세요.' : '다른 센터명이나 지역으로 검색해 주세요.'}</p></div>}
  </section>;
}
