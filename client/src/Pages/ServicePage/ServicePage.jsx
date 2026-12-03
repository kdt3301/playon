import { useState } from 'react';
import PortalLayout from '../../Components/PortalLayout.jsx';
import BackButton from '../../Components/BackButton.jsx';
import CenterDiscountSection from '../../Components/CenterDiscountSection/CenterDiscountSection.jsx';
import useRegisteredCenters from '../../Hooks/useRegisteredCenters.js';
import CenterFinderPage from '../CenterFinderPage/CenterFinderPage.jsx';
import FacilityPage from '../FacilityPage/FacilityPage.jsx';
import SchedulePage from '../SchedulePage/SchedulePage.jsx';
import GuidePage from '../GuidePage/GuidePage.jsx';
import './ServicePage.css';

const info = {
  guide: ['이용 안내', '센터 검색, 수강신청, 시설 예약 및 본인 예약 조회를 이용할 수 있습니다. 이용 요금은 센터 방문 시 현장 결제로 진행됩니다.'],
  'center-register': ['내 센터 등록', '내 센터 등록 신청을 준비하고 있습니다.'],
  'account-link': ['외부 계정 연동', '외부 스포츠센터 계정 연동 기능은 준비 중입니다.'],
  missing: ['페이지를 찾을 수 없습니다.', '메뉴를 확인하거나 홈으로 돌아가 주세요.'],
};

export default function ServicePage({ service }) {
  if (service === 'guide') return <GuidePage />;
  if (service === 'centers') return <CenterFinderPage />;
  if (service === 'facilities') return <FacilityPage />;
  if (service === 'schedules') return <SchedulePage />;
  const [title, description] = service === 'events' ? ['할인/혜택', ''] : info[service] || info.missing;
  return (
    <PortalLayout active={service}>
      <main className="portal-content">
        <BackButton fallbackHref="#/main" fallbackLabel="홈" />
        <div className="portal-page-heading"><h1>{title}</h1></div>
        <section className="portal-panel">
          {service === 'events' ? <RegisteredCenterBenefits /> : <p>{description}</p>}
        </section>
      </main>
    </PortalLayout>
  );
}

function RegisteredCenterBenefits() {
  const registered = useRegisteredCenters();
  const [selectedCenter, setSelectedCenter] = useState(null);

  if (registered.loading) {
    return <div className="query-state" role="status"><p>등록한 센터 정보를 확인하고 있습니다.</p></div>;
  }

  if (!registered.canUse || !registered.hasRegistered) {
    return (
      <div className="query-state">
        <p>센터 찾기/등록에서 이용할 센터를 먼저 등록해 주세요.</p>
        <small>내가 등록한 센터별 할인·혜택 정보를 한눈에 모아 볼 수 있습니다.</small>
        <a className="portal-button portal-button-primary" href="#/centers">센터 찾기/등록으로 이동</a>
      </div>
    );
  }

  return (
    <div className="center-benefits">
      <p className="center-benefits-intro">
        내가 등록한 센터별 할인·혜택 목록입니다. 센터를 선택해 할인 안내를 확인해 보세요.
      </p>
      {selectedCenter && (
        <div className="center-benefits-detail">
          <CenterDiscountSection
            key={selectedCenter.id}
            centerId={selectedCenter.id}
            heading={`${selectedCenter.name} 할인·혜택 안내`}
          />
        </div>
      )}
      <div className="portal-data-grid center-benefits-grid">
        {registered.items.map(center => {
          const active = selectedCenter?.id === center.id;
          return (
            <button
              type="button"
              key={center.id}
              className={`portal-data-card center-benefit-card${active ? ' is-selected' : ''}`}
              aria-pressed={active}
              onClick={() => setSelectedCenter(center)}
            >
              <span className="center-benefit-status">{center.status}</span>
              <h2>{center.name}</h2>
              <p className="center-benefit-address">{center.address || center.region}</p>
              {center.sports?.length > 0 && (
                <p className="center-benefit-sports">{center.sports.join(' · ')}</p>
              )}
              <span className="center-benefit-cta">할인/혜택 상세 보기 ›</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
