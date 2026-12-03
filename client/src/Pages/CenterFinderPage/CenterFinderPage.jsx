import { useEffect, useRef, useState } from 'react';
import PortalLayout from '../../Components/PortalLayout.jsx';
import BackButton from '../../Components/BackButton.jsx';
import Toast from '../../Components/Toast/Toast.jsx';
import AiCenterRecommend from '../../Components/AiCenterRecommend/AiCenterRecommend.jsx';
import useSession from '../../Hooks/useSession.js';
import useNearbyCenters, { NEARBY_RADIUS_KM, RADIUS_OPTIONS } from '../../Hooks/useNearbyCenters.js';
import useRegisteredCenters from '../../Hooks/useRegisteredCenters.js';
import useToast from '../../Hooks/useToast.js';
import { fetchCenters } from '../../Services/serverCenters.js';
import { centerApplicationStore } from '../../Services/centerApplicationApi.js';
import { MOCK_MODE, errorText } from '../../Services/apiClient.js';
import { filterCenters, centerSports } from '../../Utils/centerSearch.js';
import { loginNavigation } from '../../Services/loginNavigation.js';
import { roleOf } from '../../Utils/roles.js';
import './CenterFinderPage.css';

const SEARCH_DEBOUNCE_MS = 200;
const SUGGESTION_LIMIT = 6;

export default function CenterFinderPage() {
  const session = useSession();
  // 로그아웃 또는 사용자 전환 시 하위 상태를 해제해 위치와 진행 중 요청을 폐기합니다.
  return (
    <PortalLayout active="centers">
      <main className="portal-content center-directory">
        <BackButton fallbackHref="#/main" fallbackLabel="홈" />
        <div className="portal-page-heading center-directory-heading">
          <h1>센터 찾기/등록</h1>
          {!session.isAdmin && (
            <a className="portal-button portal-button-primary" href="#/center-register">
              내 센터 등록 신청
            </a>
          )}
        </div>
        <CenterDirectory
          key={session.user ? session.user.id || session.user.displayName || 'member' : 'guest'}
          user={session.user}
          isAdmin={session.isAdmin}
          sessionStatus={session.status}
        />
      </main>
    </PortalLayout>
  );
}

export function CenterDirectory({ user, isAdmin = false, sessionStatus }) {
  const [search, setSearch] = useState('');
  const [sport, setSport] = useState('');
  const [radiusKm, setRadiusKm] = useState(NEARBY_RADIUS_KM);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [queryResult, setQueryResult] = useState({ key: '', status: 'idle', items: [], error: '' });
  const searchBoxRef = useRef(null);
  const nearby = useNearbyCenters(user);
  const registered = useRegisteredCenters();
  const toast = useToast();

  const trimmedSearch = search.trim();
  const hasSearch = trimmedSearch.length > 0;
  const nearbyActive = nearby.enabled && Boolean(nearby.position);
  const shouldFetch = nearbyActive || hasSearch;
  const lat = nearbyActive ? nearby.position.latitude : null;
  const lng = nearbyActive ? nearby.position.longitude : null;
  const queryKey = shouldFetch ? `${trimmedSearch}|${lat ?? ''}|${lng ?? ''}|${nearbyActive ? radiusKm : ''}` : '';

  useEffect(() => {
    function handleOutsideClick(event) {
      if (!searchBoxRef.current?.contains(event.target)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('pointerdown', handleOutsideClick);
    return () => document.removeEventListener('pointerdown', handleOutsideClick);
  }, []);

  useEffect(() => {
    if (!shouldFetch) return undefined;

    const controller = new AbortController();
    let active = true;
    const delay = hasSearch ? SEARCH_DEBOUNCE_MS : 0;

    const timer = setTimeout(async () => {
      try {
        let items;
        if (MOCK_MODE) {
          const position = lat !== null && lng !== null ? { latitude: lat, longitude: lng } : null;
          items = filterCenters(centerApplicationStore.getApproved(), trimmedSearch, position, '', radiusKm);
        } else {
          items = await fetchCenters({
            search: trimmedSearch,
            latitude: lat,
            longitude: lng,
            radiusKm,
            signal: controller.signal,
          });
        }
        if (!active || controller.signal.aborted) return;
        setQueryResult({ key: queryKey, status: 'ready', items, error: '' });
      } catch (error) {
        if (!active || controller.signal.aborted || error?.name === 'AbortError') return;
        setQueryResult({
          key: queryKey,
          status: 'error',
          items: [],
          error: errorText(error, '스포츠센터 목록을 조회하지 못했습니다.'),
        });
      }
    }, delay);

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [shouldFetch, hasSearch, trimmedSearch, lat, lng, radiusKm, queryKey]);

  function handleToggle(checked) {
    setSport('');
    void nearby.toggle(checked);
  }

  function handleRadiusChange(nextRadius) {
    setRadiusKm(nextRadius);
    setSport('');
  }

  function handleSearchChange(event) {
    const next = event.target.value;
    setSearch(next);
    setSport('');
    setDropdownOpen(Boolean(next.trim()));
  }

  function handleClearSearch() {
    setSearch('');
    setSport('');
    setDropdownOpen(false);
  }

  function handleSearchKeyDown(event) {
    if (event.key === 'Escape') {
      setDropdownOpen(false);
    }
  }

  async function handleToggleRegister(center) {
    if (!registered.canUse) {
      toast.show('일반 회원 또는 센터 운영자 계정으로 이용할 센터를 등록할 수 있습니다.');
      return;
    }
    try {
      const added = await registered.toggle(center);
      toast.show(
        added
          ? `${center.name}을(를) 이용 센터로 등록했습니다.`
          : `${center.name} 등록을 해제했습니다.`,
        'success',
      );
    } catch (error) {
      toast.show(errorText(error, '센터 등록 상태를 변경하지 못했습니다.'));
    }
  }

  const isCurrent = shouldFetch && queryResult.key === queryKey;
  const isSearching = shouldFetch && !isCurrent;
  const fetchError = isCurrent && queryResult.status === 'error' ? queryResult.error : '';
  const fetchedCenters = isCurrent && queryResult.status === 'ready' ? queryResult.items : [];
  const sports = centerSports(fetchedCenters);
  const visibleCenters = sport
    ? fetchedCenters.filter(center => (center.sports || []).includes(sport))
    : fetchedCenters;
  const suggestions = fetchedCenters.slice(0, SUGGESTION_LIMIT);
  const showDropdown = dropdownOpen && hasSearch && nearby.status !== 'loading';

  return (
    <section className="portal-panel">
      <Toast notification={toast.notification} onClose={toast.close} />

      {registered.canUse && (
        <div className="center-directory-registered-bar">
          <p>
            현재 내가 등록한 이용 센터: <strong>{registered.items.length}곳</strong>
            {registered.items.length > 0 && ' · 등록한 센터의 프로그램·시설·일정·할인/혜택이 노출됩니다.'}
          </p>
          {['USER', 'CENTER_OPERATOR'].includes(roleOf(user)) && (
            <a className="portal-button" href="#/mypage">마이페이지에서 관리</a>
          )}
        </div>
      )}

      <AiCenterRecommend
        user={user}
        isAdmin={isAdmin}
        nearbyPosition={nearbyActive ? nearby.position : null}
        radiusKm={radiusKm}
        onRadiusChange={handleRadiusChange}
        registered={registered}
        onToggleRegister={handleToggleRegister}
      />

      <div className="center-directory-controls">
        <div className="center-directory-search-wrap" ref={searchBoxRef}>
          <label htmlFor="center-search">센터명 · 지역 · 운동 종목 검색</label>
          <div className="center-directory-search-input-row">
            <input
              id="center-search"
              type="search"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={showDropdown}
              aria-controls="center-search-suggestions"
              value={search}
              onChange={handleSearchChange}
              onFocus={() => { if (hasSearch) setDropdownOpen(true); }}
              onKeyDown={handleSearchKeyDown}
              placeholder={
                nearbyActive
                  ? `내 주변 ${radiusKm}km 이내 센터명, 주소, 운동 종목 검색 (예: 안양, 수영)`
                  : '센터명, 지역, 주소, 운동 종목 검색 (예: 안양, 헬스, 수영)'
              }
              autoComplete="off"
            />
            {search && (
              <button
                type="button"
                className="center-directory-clear-btn"
                onClick={handleClearSearch}
                aria-label="검색어 지우기"
              >
                지우기
              </button>
            )}
          </div>

          {showDropdown && (
            <div className="center-directory-suggestions" id="center-search-suggestions" role="listbox" aria-label="연관 검색 미리보기">
              <div className="center-directory-suggestions-head">
                <span>연관 검색 미리보기</span>
                <span className={`center-directory-scope-badge${nearbyActive ? ' is-nearby' : ''}`}>
                  {nearbyActive ? `주변 ${radiusKm}km 이내 한정` : '전체 등록 센터'}
                </span>
              </div>
              {isSearching ? (
                <p className="center-directory-suggestions-status" role="status">검색 중입니다...</p>
              ) : fetchError ? (
                <p className="center-directory-suggestions-status is-error" role="alert">{fetchError}</p>
              ) : suggestions.length > 0 ? (
                <ul>
                  {suggestions.map(center => (
                    <li key={center.id} role="option" aria-selected="false">
                      <a
                        className="center-directory-suggestion-link"
                        href={`#/centers/${encodeURIComponent(center.id)}`}
                        onClick={() => setDropdownOpen(false)}
                      >
                        <span className="center-directory-suggestion-main">
                          <strong>
                            {center.name}
                            {registered.isRegistered(center.id) && (
                              <span className="center-directory-inline-badge">등록됨</span>
                            )}
                          </strong>
                          {nearbyActive && Number.isFinite(center.distanceKm) && (
                            <span className="center-directory-suggestion-dist">
                              {center.distanceKm.toFixed(2)} km
                            </span>
                          )}
                        </span>
                        <span className="center-directory-suggestion-sub">
                          {center.address || center.region}
                          {center.sports?.length ? ` · ${center.sports.join(', ')}` : ''}
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="center-directory-suggestions-status">
                  {nearbyActive
                    ? `주변 ${radiusKm}km 이내에 검색어와 일치하는 센터가 없습니다.`
                    : '검색어와 일치하는 센터가 없습니다.'}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="center-directory-location-bar">
          {sessionStatus === 'loading' ? (
            <p className="center-directory-location-note" role="status">회원 정보를 확인하고 있습니다.</p>
          ) : user ? (
            <div className="center-directory-location-copy">
              <label className="center-directory-toggle">
                <input
                  type="checkbox"
                  role="switch"
                  aria-checked={nearby.requested}
                  checked={nearby.requested}
                  onChange={event => handleToggle(event.target.checked)}
                  aria-describedby="nearby-help"
                />
                <span className="center-directory-switch" aria-hidden="true" />
                <span className="center-directory-toggle-label">주변 위치 찾기</span>
                <span className={`center-directory-toggle-state${nearby.requested ? ' is-on' : ''}`}>
                  {nearby.status === 'loading' ? '확인 중' : nearby.requested ? 'ON' : 'OFF'}
                </span>
              </label>
              <div className="center-directory-radius-row">
                <span className="center-directory-radius-label">검색 반경</span>
                <div className="center-directory-radius-group" role="group" aria-label="주변 검색 반경 선택">
                  {RADIUS_OPTIONS.map(option => (
                    <button
                      key={option}
                      type="button"
                      className={`center-directory-radius-btn${radiusKm === option ? ' is-active' : ''}`}
                      aria-pressed={radiusKm === option}
                      onClick={() => handleRadiusChange(option)}
                    >
                      {option}km
                    </button>
                  ))}
                </div>
              </div>
              <p id="nearby-help">
                {nearbyActive
                  ? `켜짐: 반경 ${radiusKm}km 이내 센터만 조회·검색됩니다.`
                  : `켜고 위치 액세스를 허용하면 내 주변 ${radiusKm}km 이내 센터만 확인·검색할 수 있습니다.`}
              </p>
            </div>
          ) : (
            <div className="center-directory-location-login">
              <p>주변 위치 찾기(기본 {radiusKm}km 이내)는 로그인 후 이용할 수 있습니다.</p>
              <a
                className="portal-button"
                href="#/login"
                onClick={() => loginNavigation.remember('#/centers')}
              >
                로그인하기
              </a>
              {sessionStatus === 'unavailable' && <small>현재 회원 여부를 확인할 수 없습니다.</small>}
            </div>
          )}
        </div>
      </div>

      {nearby.message && (
        <p
          className={`center-directory-message${nearby.status === 'error' ? ' is-error' : ''}`}
          role={nearby.status === 'error' ? 'alert' : 'status'}
        >
          {nearby.message}
        </p>
      )}

      {fetchError && (
        <p className="center-directory-message is-error" role="alert">
          {fetchError}
        </p>
      )}

      {!shouldFetch && nearby.status !== 'loading' && (
        <div className="center-directory-idle">
          <h2>스포츠센터를 찾아보세요</h2>
          <p>센터명이나 지역을 검색하거나, 주변 위치 찾기를 켜서 스포츠센터를 확인해 보세요.</p>
        </div>
      )}

      {!shouldFetch && nearby.status === 'loading' && (
        <div className="center-directory-idle" role="status">
          <h2>현재 위치를 확인하고 있습니다</h2>
          <p>브라우저 위치 권한 팝업에서 위치 액세스를 허용해 주세요.</p>
        </div>
      )}

      {shouldFetch && isSearching && (
        <div className="center-directory-idle" role="status">
          <h2>스포츠센터를 검색하고 있습니다</h2>
          <p>
            {nearbyActive
              ? `내 주변 ${radiusKm}km 이내의 등록 센터를 확인하고 있습니다.`
              : '입력하신 검색어와 일치하는 등록 센터를 확인하고 있습니다.'}
          </p>
        </div>
      )}

      {shouldFetch && !isSearching && !fetchError && fetchedCenters.length === 0 && (
        <div className="center-directory-empty">
          <h2>
            {nearbyActive && hasSearch
              ? `주변 ${radiusKm}km 이내에 검색어와 일치하는 센터가 없습니다`
              : nearbyActive
                ? `주변 ${radiusKm}km 이내에 등록된 센터가 없습니다`
                : '검색어와 일치하는 센터가 없습니다'}
          </h2>
          <p>
            {nearbyActive && hasSearch
              ? `주변 ${radiusKm}km 이내에 검색어와 일치하는 센터가 없습니다. 검색 반경을 넓히거나 주변 위치 찾기를 꺼서 전체 센터를 검색해 보세요.`
              : nearbyActive
                ? `주변 ${radiusKm}km 이내에 등록된 센터가 없습니다. 검색 반경을 5km·10km로 넓히거나 내 센터 등록을 신청해 보세요.`
                : '다른 센터명, 지역, 주소 또는 운동 종목으로 검색해 보거나 내 센터 등록을 신청해 보세요.'}
          </p>
          {!isAdmin && (
            <div className="center-directory-empty-actions">
              <a className="portal-button portal-button-primary" href="#/center-register">
                내 센터 등록 신청
              </a>
            </div>
          )}
        </div>
      )}

      {shouldFetch && !isSearching && !fetchError && fetchedCenters.length > 0 && (
        <>
          <div className="center-directory-results">
            <p role="status">
              {nearbyActive
                ? hasSearch
                  ? <>내 주변 {radiusKm}km 이내 <strong>&ldquo;{trimmedSearch}&rdquo;</strong> 검색 결과 <strong>{visibleCenters.length}개</strong> · 가까운 순</>
                  : <>내 주변 {radiusKm}km 이내 센터 <strong>{visibleCenters.length}개</strong> · 가까운 순</>
                : <>전체 센터 <strong>&ldquo;{trimmedSearch}&rdquo;</strong> 검색 결과 <strong>{visibleCenters.length}개</strong></>}
            </p>
            <div className="center-directory-results-actions">
              {sports.length > 0 && (
                <label className="center-directory-inline-sport">
                  <span>종목</span>
                  <select value={sport} onChange={event => setSport(event.target.value)}>
                    <option value="">전체</option>
                    {sports.map(item => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </select>
                </label>
              )}
              {(hasSearch || sport) && (
                <button type="button" onClick={handleClearSearch}>
                  초기화
                </button>
              )}
            </div>
          </div>

          {visibleCenters.length > 0 ? (
            <div className="center-directory-grid">
              {visibleCenters.map(center => {
                const isRegistered = registered.isRegistered(center.id);
                const isBusy = registered.busyId === center.id;
                return (
                  <article className={`center-directory-card${isRegistered ? ' is-registered' : ''}`} key={center.id}>
                    <div className="center-directory-card-top">
                      <span className={`center-directory-status${center.status === '운영 중' ? ' is-open' : ''}`}>
                        {center.status}
                      </span>
                      {isRegistered && <span className="center-directory-registered-badge">등록됨</span>}
                    </div>
                    <h2>{center.name}</h2>
                    <p className="center-directory-region">{center.region}</p>
                    <p className="center-directory-address">{center.address}</p>
                    <ul className="center-directory-sports" aria-label="운영 종목">
                      {center.sports.map(item => <li key={item}>{item}</li>)}
                    </ul>
                    {nearbyActive && Number.isFinite(center.distanceKm) && (
                      <p className="center-directory-distance">직선거리 {center.distanceKm.toFixed(2)} km</p>
                    )}
                    <div className="center-directory-card-actions">
                      <a
                        className="center-directory-detail-link"
                        href={`#/centers/${encodeURIComponent(center.id)}`}
                        aria-label={`${center.name} 상세 보기`}
                      >
                        상세 보기
                      </a>
                      {!isAdmin && (!user ? (
                        <a
                          className="portal-button portal-button-primary center-directory-register-btn"
                          href="#/login"
                          onClick={() => loginNavigation.remember('#/centers')}
                        >
                          센터 등록하기
                        </a>
                      ) : (
                        <button
                          type="button"
                          className={`portal-button center-directory-register-btn${isRegistered ? ' is-registered' : ' portal-button-primary'}`}
                          disabled={isBusy}
                          aria-pressed={isRegistered}
                          onClick={() => void handleToggleRegister(center)}
                        >
                          {isBusy ? '처리 중...' : isRegistered ? '등록됨 / 등록 해제' : '센터 등록하기'}
                        </button>
                      ))}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="center-directory-empty">
              <h2>선택한 종목과 일치하는 센터가 없습니다</h2>
              <p>종목 필터를 전체로 변경해 확인해 주세요.</p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
