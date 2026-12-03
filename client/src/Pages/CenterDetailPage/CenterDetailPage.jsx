import { useEffect, useRef, useState } from 'react';
import PortalLayout from '../../Components/PortalLayout.jsx';
import BackButton from '../../Components/BackButton.jsx';
import PortalIcon from '../../Components/PortalIcon.jsx';
import CenterDiscountSection from '../../Components/CenterDiscountSection/CenterDiscountSection.jsx';
import useCenterApplications from '../../Hooks/useCenterApplications.js';
import useQuery from '../../Hooks/useQuery.js';
import { MOCK_MODE } from '../../Services/apiClient.js';
import { fetchCenterDetail } from '../../Services/serverCenters.js';
import { programStore } from '../../Services/programState.js';
import { centerDetailData } from '../../Utils/centerDetail.js';
import { getKakaoMapKey } from '../../Services/centerAddressApi.js';
import { mountCenterMap } from '../../Services/mapApi.js';
import { weekdayNames } from '../../Utils/programs.js';
import './CenterDetailPage.css';

const appKey = getKakaoMapKey();
const money = value => Number(value).toLocaleString('ko-KR', { maximumFractionDigits: 2 });

export default function CenterDetailPage({ id }) {
  const { approvedCenters, status: listStatus } = useCenterApplications();
  const detailQuery = useQuery(fetchCenterDetail, id, { enabled: !MOCK_MODE && Boolean(id) });

  const mockFound = MOCK_MODE ? (approvedCenters.find(item => item.id === id) || null) : null;
  const center = MOCK_MODE
    ? (mockFound ? { ...mockFound, publicFacilities: programStore.getFacilities().filter(item => item.centerId === mockFound.id) } : null)
    : (detailQuery.data || null);
  const loading = MOCK_MODE ? listStatus === 'loading' : detailQuery.status === 'loading';

  return (
    <PortalLayout active="centers">
      <main className="portal-content center-detail-page">
        <BackButton fallbackHref="#/centers" fallbackLabel="센터 찾기/등록" />
        {center ? (
          <CenterDetail center={center} />
        ) : loading ? (
          <section className="portal-panel">
            <div className="query-state" role="status">
              <p>센터 정보를 불러오고 있습니다.</p>
            </div>
          </section>
        ) : detailQuery.status === 'error' && !MOCK_MODE ? (
          <section className="portal-panel">
            <div className="query-state" role="alert">
              <p>{detailQuery.error?.message || '센터 정보를 불러오지 못했습니다.'}</p>
              <button type="button" className="portal-button" onClick={detailQuery.reload}>다시 시도</button>
            </div>
          </section>
        ) : (
          <section className="portal-panel">
            <h1>센터를 찾을 수 없습니다.</h1>
            <p>공개된 센터 정보를 확인해 주세요.</p>
          </section>
        )}
      </main>
    </PortalLayout>
  );
}

export function CenterDetail({ center }) {
  const info = centerDetailData(center);

  return (
    <>
      <div className="portal-page-heading center-detail-heading">
        <h1>{center.name}</h1>
        <div className="center-detail-heading-meta">
          {center.status && (
            <span className={`center-detail-status${center.status !== '운영 중' ? ' is-closed' : ''}`}>
              {center.status}
            </span>
          )}
          {info.websiteUrl && (
            <a
              className="portal-button center-detail-website-btn"
              href={info.websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              공식 홈페이지 ↗
            </a>
          )}
        </div>
      </div>

      <section className="portal-panel center-detail-content">
        <CenterKakaoMap
          key={`${center.id}-${center.latitude ?? ''}-${center.longitude ?? ''}-${center.address || ''}`}
          center={center}
          fullAddress={info.fullAddress}
        />

        <p className="center-detail-address">
          <PortalIcon name="pin" />
          <span>{info.fullAddress || '등록된 정보가 없습니다.'}</span>
        </p>

        <section className="center-detail-section" aria-labelledby="center-basic-info">
          <h2 id="center-basic-info">기본 정보</h2>
          <dl className="center-detail-hours">
            <div>
              <dt>기본 주소</dt>
              <dd>{info.address || <span className="center-detail-empty">등록된 정보가 없습니다.</span>}</dd>
            </div>
            <div>
              <dt>상세 주소</dt>
              <dd>{info.detailAddress || <span className="center-detail-empty">등록된 정보가 없습니다.</span>}</dd>
            </div>
            <div>
              <dt>연락처</dt>
              <dd>{info.contact || <span className="center-detail-empty">등록된 정보가 없습니다.</span>}</dd>
            </div>
            {info.websiteUrl && (
              <div>
                <dt>공식 홈페이지</dt>
                <dd>
                  <a
                    className="center-detail-website-link"
                    href={info.websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {info.websiteUrl}
                  </a>
                </dd>
              </div>
            )}
            {info.hasSplitHours ? (
              <>
                <div>
                  <dt>평일 운영시간</dt>
                  <dd>{info.weekdayHours}</dd>
                </div>
                <div>
                  <dt>주말 운영시간</dt>
                  <dd>{info.weekendHours}</dd>
                </div>
              </>
            ) : (
              <div>
                <dt>운영시간</dt>
                <dd>{info.commonHours || <span className="center-detail-empty">등록된 정보가 없습니다.</span>}</dd>
              </div>
            )}
            <div>
              <dt>휴무일</dt>
              <dd>{info.holidays || <span className="center-detail-empty">등록된 정보가 없습니다.</span>}</dd>
            </div>
          </dl>
        </section>

        <section className="center-detail-section" aria-labelledby="center-sports-info">
          <h2 id="center-sports-info">제공 운동 종목</h2>
          {info.sports.length > 0 ? (
            <ul className="center-detail-sports" aria-label="제공 운동 종목 목록">
              {info.sports.map(sport => (
                <li key={sport}>{sport}</li>
              ))}
            </ul>
          ) : (
            <p className="center-detail-empty">등록된 정보가 없습니다.</p>
          )}
        </section>

        <section className="center-detail-section" aria-labelledby="center-intro-info">
          <h2 id="center-intro-info">센터 소개</h2>
          {info.description ? (
            <p className="center-detail-text">{info.description}</p>
          ) : (
            <p className="center-detail-empty">등록된 정보가 없습니다.</p>
          )}
        </section>

        <section className="center-detail-section" aria-labelledby="center-facilities-info">
          <h2 id="center-facilities-info">주요 시설 정보</h2>
          {info.facilitiesInfo && (
            <p className="center-detail-text">{info.facilitiesInfo}</p>
          )}
          {info.publicFacilities.length > 0 && (
            <div className="center-detail-facility-list">
              <h3>등록된 대관 가능 시설 ({info.publicFacilities.length}개)</h3>
              <div className="center-detail-facility-grid">
                {info.publicFacilities.map(facility => (
                  <article key={facility.id} className="center-detail-facility-card">
                    <div className="center-detail-facility-top">
                      <strong>{facility.name}</strong>
                      <span className="center-detail-facility-type">{facility.type}</span>
                    </div>
                    <p className="center-detail-facility-meta">
                      {facility.location ? `위치: ${facility.location}` : '위치 확인 중'}
                      {facility.maxCapacity ? ` · 최대 ${facility.maxCapacity}명` : ''}
                    </p>
                    <p className="center-detail-facility-meta">
                      {facility.weekdays?.length > 0 ? `${facility.weekdays.map(day => weekdayNames[day]).join('·')} ` : ''}
                      {facility.openTime} ~ {facility.closeTime}
                    </p>
                    <div className="center-detail-facility-footer">
                      <span>시간당 {money(facility.hourlyFee)}원 · 현장 결제</span>
                      <a className="portal-button" href={`#/facilities/${encodeURIComponent(facility.id)}`}>
                        시설 상세
                      </a>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}
          {!info.facilitiesInfo && info.publicFacilities.length === 0 && (
            <p className="center-detail-empty">등록된 정보가 없습니다.</p>
          )}
        </section>

        <section className="center-detail-section" aria-labelledby="center-discounts-info">
          <h2 id="center-discounts-info">할인·혜택</h2>
          <CenterDiscountSection centerId={center.id} />
        </section>
      </section>
    </>
  );
}

function CenterKakaoMap({ center, fullAddress }) {
  const canvasRef = useRef(null);
  const [attempt, setAttempt] = useState(0);
  const [mapState, setMapState] = useState(() => ({
    status: appKey ? 'loading' : 'unavailable',
    message: appKey ? '' : '카카오맵 API 키가 설정되지 않아 지도를 표시할 수 없습니다.',
  }));

  useEffect(() => {
    if (!appKey || !canvasRef.current) return;
    const controller = new AbortController();
    let active = true;
    let dispose;

    mountCenterMap(canvasRef.current, {
      appKey,
      center,
      signal: controller.signal,
    })
      .then(cleanup => {
        if (!active) { cleanup(); return; }
        dispose = cleanup;
        setMapState({ status: 'ready', message: '' });
      })
      .catch(error => {
        if (active && error?.name !== 'AbortError') {
          setMapState({
            status: 'error',
            message: error?.message || '센터 위치 지도를 불러오지 못했습니다.',
          });
        }
      });

    return () => {
      active = false;
      controller.abort();
      dispose?.();
    };
  }, [attempt, center]);

  return (
    <div
      className="center-detail-map"
      aria-label={`${center.name} 위치 지도`}
      data-map-status={mapState.status}
    >
      <div
        ref={canvasRef}
        className={`center-detail-map-canvas${mapState.status === 'ready' ? ' is-ready' : ''}`}
        aria-hidden={mapState.status !== 'ready'}
      />
      {mapState.status !== 'ready' && (
        <div
          className="center-detail-map-fallback"
          role={mapState.status === 'error' ? 'alert' : 'status'}
        >
          <span className="center-detail-map-pin" aria-hidden="true">
            <PortalIcon name="pin" />
          </span>
          <strong>
            {mapState.status === 'loading'
              ? '센터 위치 지도를 불러오는 중입니다...'
              : '지도를 표시할 수 없습니다.'}
          </strong>
          {fullAddress && <p className="center-detail-map-fallback-address">{fullAddress}</p>}
          {mapState.status !== 'loading' && mapState.message && (
            <small>{mapState.message}</small>
          )}
          {mapState.status === 'error' && appKey && (
            <button
              type="button"
              className="portal-button"
              onClick={() => {
                setMapState({ status: 'loading', message: '' });
                setAttempt(value => value + 1);
              }}
            >
              지도 다시 불러오기
            </button>
          )}
        </div>
      )}
    </div>
  );
}
