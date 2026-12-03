import { useState } from 'react';
import PortalLayout from '../../Components/PortalLayout.jsx';
import BackButton from '../../Components/BackButton.jsx';
import QueryState from '../../Components/QueryState.jsx';
import ContentImage from '../../Components/ContentImage.jsx';
import AdminConfirm from '../../Components/AdminConfirm.jsx';
import Toast from '../../Components/Toast/Toast.jsx';
import useFacilities from '../../Hooks/useFacilities.js';
import useFacilityBooking from '../../Hooks/useFacilityBooking.js';
import useRegisteredCenters from '../../Hooks/useRegisteredCenters.js';
import { koreaToday, weekdayNames } from '../../Utils/programs.js';
import { roleOf } from '../../Utils/roles.js';
import { loginNavigation } from '../../Services/loginNavigation.js';
import './FacilityPage.css';

const money = value => Number(value).toLocaleString('ko-KR', { maximumFractionDigits: 2 });

export default function FacilityPage({ id }) {
  const [date, setDate] = useState(koreaToday());
  const [filters, setFilters] = useState({ search: '', type: '', centerId: '', available: false });
  const registered = useRegisteredCenters();
  const query = useFacilities(id, date);
  const rows = Array.isArray(query.data) ? query.data : [];
  const centers = registered.items.map(center => ({ id: center.id, name: center.name }));
  const types = [...new Set(rows.map(row => row.type))];
  const filtered = rows.filter(row => (
    (!filters.type || row.type === filters.type)
    && (!filters.centerId || row.centerId === filters.centerId)
    && (!filters.available || row.canReserve)
    && `${row.name} ${row.centerName} ${row.region}`.toLocaleLowerCase().includes(filters.search.trim().toLocaleLowerCase())
  ));

  const needsCenterRegistration = !registered.loading && (!registered.canUse || !registered.hasRegistered);

  return (
    <PortalLayout active="facilities">
      <main className="portal-content facility-page">
        <BackButton fallbackHref={id ? '#/facilities' : '#/main'} fallbackLabel={id ? '시설 목록' : '홈'} />
        <div className="portal-page-heading"><h1>{id ? '시설 상세' : '시설 대관'}</h1></div>
        <p className="facility-note">내가 등록한 센터의 대관 시설만 조회·예약할 수 있습니다. 표시 금액은 예상 이용 요금이며 이용 요금은 센터 방문 시 현장 결제로 진행됩니다.</p>

        {!id && registered.loading ? (
          <section className="portal-panel">
            <div className="query-state" role="status"><p>등록한 센터 정보를 확인하고 있습니다.</p></div>
          </section>
        ) : !id && needsCenterRegistration ? (
          <section className="portal-panel">
            <div className="query-state">
              <p>센터 찾기/등록에서 이용할 센터를 먼저 등록해 주세요.</p>
              <small>내가 등록한 센터에 속한 시설만 조회하고 대관 예약할 수 있습니다.</small>
              <a className="portal-button portal-button-primary" href="#/centers">센터 찾기/등록으로 이동</a>
            </div>
          </section>
        ) : (
          <>
            {!id && (
              <form className="portal-panel facility-filters" role="search" onSubmit={event => event.preventDefault()}>
                <label>시설·센터·지역 검색
                  <input type="search" value={filters.search} onChange={event => setFilters({ ...filters, search: event.target.value })} />
                </label>
                <label>시설 유형
                  <select value={filters.type} onChange={event => setFilters({ ...filters, type: event.target.value })}>
                    <option value="">전체 유형</option>
                    {types.map(type => <option key={type}>{type}</option>)}
                  </select>
                </label>
                <label>등록한 센터
                  <select value={filters.centerId} onChange={event => setFilters({ ...filters, centerId: event.target.value })}>
                    <option value="">등록한 전체 센터</option>
                    {centers.map(center => <option key={center.id} value={center.id}>{center.name}</option>)}
                  </select>
                </label>
                <label>예약 기준 날짜
                  <input type="date" min={koreaToday()} value={date} onChange={event => setDate(event.target.value)} />
                </label>
                <label className="facility-available-filter">
                  <input type="checkbox" checked={filters.available} onChange={event => setFilters({ ...filters, available: event.target.checked })} />
                  선택 날짜 예약 가능 시설만
                </label>
              </form>
            )}
            <section className="portal-panel">
              <QueryState query={query} emptyText="등록한 센터에 공개된 시설이 없습니다." pendingText="시설 조회를 준비 중입니다.">
                {result => (id
                  ? result ? <FacilityDetail key={result.id} facility={result} isRegisteredCenter={registered.isRegistered(result.centerId)} /> : <p>공개된 시설을 찾을 수 없습니다.</p>
                  : filtered.length ? (
                    <div className="facility-grid">
                      {filtered.map(row => (
                        <article className="portal-data-card facility-card" key={row.id}>
                          <a href={`#/facilities/${encodeURIComponent(row.id)}`}>
                            <FacilityImage facility={row} />
                            <h2>{row.name}</h2>
                            <p>{row.centerName} · {row.type}</p>
                            <p>{row.description?.replace('개발용 가상 시설입니다.', '')}</p>
                            <p>{row.weekdays.map(day => weekdayNames[day]).join('·')} {row.openTime} ~ {row.closeTime}</p>
                            <p>시간당 {money(row.hourlyFee)}원 · {row.canReserve ? '예약 가능' : '선택 날짜 예약 불가'}</p>
                          </a>
                          <a className="portal-button" href={`#/facilities/${encodeURIComponent(row.id)}`}>상세 보기</a>
                        </article>
                      ))}
                    </div>
                  ) : <div className="query-state" role="status"><p>검색 결과가 없습니다.</p></div>)}
              </QueryState>
            </section>
          </>
        )}
      </main>
    </PortalLayout>
  );
}

function FacilityImage({ facility }) {
  return (
    <ContentImage
      src={facility.imageUrl}
      className="facility-cover"
      alt={`${facility.name} 대표 이미지`}
      fallback={<div className="facility-cover facility-cover-empty">시설 이미지 준비 중</div>}
    />
  );
}

function FacilityDetail({ facility, isRegisteredCenter }) {
  const booking = useFacilityBooking(facility);
  const error = booking.quote ? Object.values(booking.quote.errors)[0] : '';

  return (
    <article className="facility-detail">
      <FacilityImage facility={facility} />
      <h2>{facility.name}</h2>
      <p>{facility.centerName} · {facility.type}</p>
      <p>시설 위치: {facility.location || facility.address || '확인 중'} · 최대 인원: {facility.maxCapacity || '확인 중'}</p>
      <p>{facility.description?.replace('개발용 가상 시설입니다.', '')}</p>
      <p>운영: {facility.weekdays.map(day => weekdayNames[day]).join('·')} {facility.openTime} ~ {facility.closeTime} · 예약 단위 {facility.slotMinutes}분</p>
      <p>시간당 {money(facility.hourlyFee)}원</p>
      <h3>시설 이용 안내</h3>
      <p className="facility-rules">{facility.rules?.replace('개발용 안내입니다.', '')}</p>
      <h3>날짜 및 시간 선택</h3>
      <div className="facility-booking-fields">
        <label>예약 날짜
          <input type="date" min={koreaToday()} value={booking.draft.date} onChange={event => booking.date(event.target.value)} />
        </label>
        <label>시작 시간
          <select value={booking.draft.startTime} onChange={event => booking.start(event.target.value)}>
            <option value="">선택해 주세요</option>
            {booking.slots.map(slot => (
              <option key={slot.startTime} value={slot.startTime} disabled={!slot.available}>
                {slot.startTime}{!slot.available ? ' (예약 불가)' : ''}
              </option>
            ))}
          </select>
        </label>
        <label>종료 시간
          <select value={booking.draft.endTime} onChange={event => booking.setEnd(event.target.value)}>
            <option value="">선택해 주세요</option>
            {booking.ends.map(time => <option key={time}>{time}</option>)}
          </select>
        </label>
      </div>
      <div className="facility-slots" aria-label="예약 가능한 시간대">
        {booking.slots.map(slot => (
          <button
            type="button"
            key={slot.startTime}
            disabled={!slot.available}
            aria-pressed={booking.draft.startTime === slot.startTime}
            onClick={() => booking.choose(slot)}
            title={slot.reason}
          >
            {slot.startTime} ~ {slot.endTime}
            <small>{slot.label || (slot.available ? '예약 가능' : '예약 불가')}</small>
          </button>
        ))}
      </div>
      {!booking.slots.length && <p>선택한 날짜는 운영일이 아니거나 예약 시간을 확인할 수 없습니다.</p>}
      {error && <p className="facility-error" role="status">{error}</p>}
      {booking.quote?.estimatedFee !== null && booking.quote?.estimatedFee !== undefined && (
        <p>예상 이용 요금: <strong>{money(booking.quote.estimatedFee)}원</strong> · 센터 방문 시 현장 결제</p>
      )}
      <div className="facility-actions">
        {!booking.session.user ? (
          <a className="portal-button portal-button-primary" href="#/login" onClick={() => loginNavigation.remember(`#/facilities/${facility.id}`)}>
            로그인 후 예약하기
          </a>
        ) : !['USER', 'CENTER_OPERATOR'].includes(roleOf(booking.session.user)) ? (
          <p className="facility-error" role="status">시설 예약은 일반 회원 또는 센터 운영자 계정으로 이용할 수 있습니다.</p>
        ) : !isRegisteredCenter ? (
          <>
            <p className="facility-error" role="status">내가 등록한 센터의 시설만 대관 예약할 수 있습니다.</p>
            <a className="portal-button portal-button-primary" href="#/centers">센터 찾기/등록에서 등록하기</a>
          </>
        ) : (
          <button className="portal-button portal-button-primary" type="button" onClick={booking.request}>
            현장 결제 예약
          </button>
        )}
      </div>
      <Toast notification={booking.toast.notification} onClose={booking.toast.close} />
      {booking.confirmation && (
        <AdminConfirm
          title="현장 결제 예약 확인"
          description="예약 날짜와 이용 시간을 확인해 주세요."
          confirmLabel="현장 결제 예약"
          icon="court"
          hint="이용 요금은 센터 방문 시 현장 결제로 진행됩니다."
          summary={[
            ['예약번호', '저장 후 발급'],
            ['센터명', facility.centerName],
            ['시설명', facility.name],
            ['예약 날짜', booking.confirmation.draft.date],
            ['예약 시간', `${booking.confirmation.draft.startTime} ~ ${booking.confirmation.draft.endTime}`],
            ['예상 이용 금액', `${money(booking.confirmation.estimatedFee)}원`],
          ]}
          onConfirm={booking.confirm}
          onClose={booking.close}
        />
      )}
    </article>
  );
}
