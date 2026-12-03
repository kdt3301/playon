import { useMemo, useState } from 'react';
import PortalLayout from '../../Components/PortalLayout.jsx';
import BackButton from '../../Components/BackButton.jsx';
import QueryState from '../../Components/QueryState.jsx';
import AiWeeklyTimetable from '../../Components/AiWeeklyTimetable/AiWeeklyTimetable.jsx';
import useQuery from '../../Hooks/useQuery.js';
import useRegisteredCenters from '../../Hooks/useRegisteredCenters.js';
import useSchedule from '../../Hooks/useSchedule.js';
import { fetchCenterSchedules } from '../../Services/centerScheduleDiscountApi.js';
import { koreaToday, weekdayNames } from '../../Utils/programs.js';
import { shiftMonth } from '../../Utils/schedules.js';
import {
  CENTER_SCHEDULE_TYPES,
  formatSchedulePeriod,
  parseMonthParts,
  scheduleTypeMeta,
  schedulesOnDate,
} from '../../Utils/centerSchedules.js';
import './SchedulePage.css';

const loadOfficialSchedules = ({ id: params, signal }) => fetchCenterSchedules({ ...params, signal });

export default function SchedulePage() {
  const registered = useRegisteredCenters();
  const centers = registered.items;
  const [selectedCenter, setCenter] = useState('');
  const [month, setMonth] = useState(() => koreaToday().slice(0, 7));
  const [date, setDate] = useState(koreaToday());
  const [type, setType] = useState('all');
  const [activeOfficial, setActiveOfficial] = useState(null);

  // 사용자가 직접 선택한 "내가 등록한 센터"만 허용 (선택 전에는 다른 센터 일정 절대 노출 금지)
  const centerId = centers.some(row => row.id === selectedCenter) ? selectedCenter : '';
  const activityType = type === 'official' ? 'all' : type;
  const query = useSchedule(centerId, month, date, activityType);

  const { year, month: monthNum } = useMemo(() => parseMonthParts(month), [month]);
  const officialParams = useMemo(() => ({ centerId, year, month: monthNum }), [centerId, year, monthNum]);
  const officialQuery = useQuery(loadOfficialSchedules, officialParams, { enabled: Boolean(centerId) });
  const officialItems = useMemo(() => officialQuery.data?.items || [], [officialQuery.data]);
  const dayOfficialItems = useMemo(() => schedulesOnDate(officialItems, date), [officialItems, date]);

  const showOfficial = type === 'all' || type === 'official';
  const showActivities = type !== 'official';

  function move(offset) {
    const next = shiftMonth(month, offset);
    setMonth(next);
    setDate(`${next}-01`);
    setActiveOfficial(null);
  }
  function today() {
    const value = koreaToday();
    setMonth(value.slice(0, 7));
    setDate(value);
    setActiveOfficial(null);
  }
  function select(value) {
    setDate(value);
    setMonth(value.slice(0, 7));
  }
  function openOfficialDetail(item, clickedDate) {
    if (clickedDate) select(clickedDate);
    setActiveOfficial(item);
  }

  const needsCenterRegistration = !registered.loading && (!registered.canUse || !registered.hasRegistered);

  return (
    <PortalLayout active="schedules">
      <main className="portal-content schedule-page">
        <BackButton fallbackHref="#/main" fallbackLabel="홈" />
        <div className="portal-page-heading"><h1>센터 일정</h1></div>
        <p className="schedule-note">
          내가 등록한 센터를 선택해 월간 공식 일정(휴관일·접수·추첨·행사)과 프로그램 수업·시설 예약 가능 시간을 확인하세요.
        </p>

        {registered.loading ? (
          <section className="portal-panel">
            <div className="query-state" role="status"><p>등록한 센터 정보를 확인하고 있습니다.</p></div>
          </section>
        ) : needsCenterRegistration ? (
          <section className="portal-panel">
            <div className="query-state">
              <p>센터 찾기/등록에서 이용할 센터를 먼저 등록해 주세요.</p>
              <small>내가 등록한 센터의 일정만 선택해 달력에서 확인할 수 있습니다.</small>
              <a className="portal-button portal-button-primary" href="#/centers">센터 찾기/등록으로 이동</a>
            </div>
          </section>
        ) : (
          <>
            <AiWeeklyTimetable centers={centers} />

            <div className="portal-panel schedule-controls">
              <label>센터 선택
                <select value={centerId} onChange={event => { setCenter(event.target.value); setActiveOfficial(null); }}>
                  <option value="">센터를 선택해 주세요</option>
                  {centers.map(center => (
                    <option key={center.id} value={center.id}>{center.name}</option>
                  ))}
                </select>
              </label>
              <label>일정 유형
                <select value={type} onChange={event => setType(event.target.value)} disabled={!centerId}>
                  <option value="all">전체 일정</option>
                  <option value="official">센터 공식 일정 (휴관·접수·행사)</option>
                  <option value="program">수강 프로그램</option>
                  <option value="facility">시설 대관</option>
                </select>
              </label>
            </div>

            {!centerId ? (
              <section className="portal-panel">
                <div className="query-state" role="status">
                  <p>상단의 &lsquo;센터 선택&rsquo;에서 일정을 확인할 센터를 선택해 주세요.</p>
                  <small>선택한 센터의 월간 달력과 날짜별 일정만 표시됩니다.</small>
                </div>
              </section>
            ) : (
              <>
                <section className="portal-panel">
                  <div className="schedule-month-heading">
                    <div className="schedule-month-buttons">
                      <button className="portal-button" type="button" onClick={() => move(-1)} aria-label="이전 달">‹</button>
                      <button className="portal-button" type="button" onClick={today}>오늘</button>
                      <button className="portal-button" type="button" onClick={() => move(1)} aria-label="다음 달">›</button>
                    </div>
                    <h2 aria-live="polite">{month.replace('-', '년 ')}월</h2>
                  </div>

                  {showOfficial && (
                    <ul className="schedule-official-legend" aria-label="센터 공식 일정 유형 안내">
                      {CENTER_SCHEDULE_TYPES.map(item => (
                        <li key={item.value}>
                          <span className={`schedule-official-badge ${item.badgeClass}`}>{item.label}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {showOfficial && officialQuery.status === 'success' && officialItems.length === 0 && (
                    <div className="schedule-official-empty" role="status">
                      <p>등록된 월간 일정표가 없습니다.</p>
                    </div>
                  )}

                  {showOfficial && officialQuery.status === 'error' && (
                    <div className="schedule-official-error" role="alert">
                      <p>{officialQuery.error?.message || '월간 공식 일정을 불러오지 못했습니다.'}</p>
                      <button type="button" className="portal-button" onClick={officialQuery.reload}>다시 시도</button>
                    </div>
                  )}

                  <div className="schedule-weekdays" aria-hidden="true">
                    {weekdayNames.map(day => <span key={day}>{day}</span>)}
                  </div>
                  <QueryState query={query.month} emptyText="표시할 달력이 없습니다.">
                    {cells => (
                      <div className="schedule-calendar" aria-label={`${month} 월간 일정`}>
                        {cells.map(cell => {
                          const cellOfficial = showOfficial ? schedulesOnDate(officialItems, cell.date) : [];
                          return (
                            <div
                              key={cell.date}
                              role="button"
                              tabIndex={0}
                              className={`schedule-cell${!cell.inMonth ? ' is-outside' : ''}${cell.date === koreaToday() ? ' is-today' : ''}${cell.date === date ? ' is-selected' : ''}`}
                              aria-pressed={cell.date === date}
                              aria-label={`${cell.date}, 공식 일정 ${cellOfficial.length}건, 수업 ${cell.programCount}건, 시설 ${cell.facilityCount}개`}
                              onClick={() => select(cell.date)}
                              onKeyDown={event => {
                                if (event.key === 'Enter' || event.key === ' ') {
                                  event.preventDefault();
                                  select(cell.date);
                                }
                              }}
                            >
                              <span className="schedule-cell-day">{Number(cell.date.slice(-2))}</span>
                              {cellOfficial.length > 0 && (
                                <div className="schedule-cell-officials">
                                  {cellOfficial.map(item => {
                                    const meta = scheduleTypeMeta(item.scheduleType);
                                    return (
                                      <button
                                        key={`${item.id}-${cell.date}`}
                                        type="button"
                                        className={`schedule-official-badge ${meta.badgeClass}`}
                                        title={`${meta.label} · ${item.title} (${formatSchedulePeriod(item.startDate, item.endDate)})`}
                                        onClick={event => {
                                          event.stopPropagation();
                                          openOfficialDetail(item, cell.date);
                                        }}
                                      >
                                        {item.title}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                              {showActivities && cell.programCount > 0 && <small>수업 {cell.programCount}</small>}
                              {showActivities && cell.facilityCount > 0 && (
                                <small className={cell.availableSlots ? 'has-slots' : ''}>
                                  대관 {cell.availableSlots ? '가능' : '불가'}
                                </small>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </QueryState>
                </section>

                <section className="portal-panel schedule-day">
                  <h2>{date} 일정</h2>

                  {showOfficial && (
                    <div className="schedule-official-day">
                      <h3>센터 공식 일정</h3>
                      {officialQuery.status === 'loading' ? (
                        <p className="schedule-note">공식 일정을 불러오고 있습니다...</p>
                      ) : dayOfficialItems.length > 0 ? (
                        <div className="schedule-official-cards">
                          {dayOfficialItems.map(item => {
                            const meta = scheduleTypeMeta(item.scheduleType);
                            return (
                              <article
                                key={item.id}
                                className={`schedule-official-card${activeOfficial?.id === item.id ? ' is-highlighted' : ''}`}
                                onClick={() => setActiveOfficial(item)}
                              >
                                <div className="schedule-official-card-top">
                                  <span className={`schedule-official-badge ${meta.badgeClass}`}>{meta.label}</span>
                                  <span className="schedule-official-period">
                                    {formatSchedulePeriod(item.startDate, item.endDate)}
                                  </span>
                                </div>
                                <h4>{item.title}</h4>
                                <p>{item.memo || '등록된 상세 메모가 없습니다.'}</p>
                              </article>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="schedule-official-day-empty">
                          {officialItems.length === 0
                            ? '등록된 월간 일정표가 없습니다.'
                            : '선택한 날짜에 등록된 센터 공식 일정이 없습니다.'}
                        </p>
                      )}
                    </div>
                  )}

                  {showActivities && (
                    <div className="schedule-activities-day">
                      <h3>수업 및 시설 대관</h3>
                      <QueryState query={query.day} emptyText="선택한 날짜의 공개 수업·시설 일정이 없습니다.">
                        {events => (
                          <div className="schedule-events">
                            {events.map(event => (
                              <article key={`${event.kind}-${event.id}`}>
                                <h4><a href={event.href}>{event.title}</a></h4>
                                <p>{event.centerName}</p>
                                {event.kind === 'program' ? (
                                  <>
                                    <p>{event.startTime} ~ {event.endTime} · {event.status === '신청 가능' ? '모집 중' : event.status}</p>
                                    <a className="portal-button" href={event.href}>프로그램 상세 보기</a>
                                  </>
                                ) : (
                                  <>
                                    <p>예약 가능 시간 {event.slots.filter(slot => slot.available).length}개</p>
                                    <ul className="schedule-slot-list">
                                      {event.slots.map(slot => (
                                        <li key={slot.startTime} className={slot.available ? 'is-available' : ''}>
                                          {slot.startTime} ~ {slot.endTime}
                                          <span>{slot.label || (slot.available ? '예약 가능' : '예약 불가')}</span>
                                        </li>
                                      ))}
                                    </ul>
                                    <a className="portal-button" href={event.href}>시설 상세 보기</a>
                                  </>
                                )}
                              </article>
                            ))}
                          </div>
                        )}
                      </QueryState>
                    </div>
                  )}
                </section>
              </>
            )}
          </>
        )}

        {activeOfficial && (
          <div
            className="schedule-detail-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="schedule-detail-modal-title"
            onClick={() => setActiveOfficial(null)}
          >
            <div className="schedule-detail-modal" onClick={e => e.stopPropagation()}>
              <div className="schedule-detail-modal-head">
                <span className={`schedule-official-badge ${scheduleTypeMeta(activeOfficial.scheduleType).badgeClass}`}>
                  {scheduleTypeMeta(activeOfficial.scheduleType).label}
                </span>
                <button
                  type="button"
                  className="schedule-detail-modal-close"
                  aria-label="닫기"
                  onClick={() => setActiveOfficial(null)}
                >
                  ×
                </button>
              </div>
              <h3 id="schedule-detail-modal-title">{activeOfficial.title}</h3>
              <dl className="schedule-detail-dl">
                <div>
                  <dt>일정 기간</dt>
                  <dd>{formatSchedulePeriod(activeOfficial.startDate, activeOfficial.endDate)}</dd>
                </div>
                <div>
                  <dt>상세 메모</dt>
                  <dd>{activeOfficial.memo || '등록된 상세 메모가 없습니다.'}</dd>
                </div>
              </dl>
              <div className="schedule-detail-modal-footer">
                <button type="button" className="portal-button portal-button-primary" onClick={() => setActiveOfficial(null)}>
                  확인
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </PortalLayout>
  );
}
