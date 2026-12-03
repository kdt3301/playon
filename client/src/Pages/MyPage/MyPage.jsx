import { MOCK_MODE, errorText } from '../../Services/apiClient.js';
import MemberProfile from '../../Components/MemberProfile/MemberProfile.jsx';
import { useState } from 'react';
import { historyRecords, courseConsultations, isCancelledRecord } from '../../Utils/recordHistory.js';
import ReservationNumber from '../../Components/ReservationNumber.jsx';
import ConsultationRecords from '../../Components/Consultations/ConsultationRecords.jsx';
import PortalLayout from '../../Components/PortalLayout.jsx';
import BackButton from '../../Components/BackButton.jsx';
import PortalIcon from '../../Components/PortalIcon.jsx';
import MemberAccess from '../../Components/MemberAccess.jsx';
import QueryState from '../../Components/QueryState.jsx';
import useMyPage from '../../Hooks/useMyPage.js';
import useRegisteredCenters from '../../Hooks/useRegisteredCenters.js';
import useToast from '../../Hooks/useToast.js';
import MyCenterApplications from '../../Components/CenterApplications/MyCenterApplications.jsx';
import { OperatorWorkspace } from '../OperatorPage/OperatorPage.jsx';
import useMemberManagement from '../../Hooks/useMemberManagement.js';
import ManagementModal from '../../Components/MemberManagement/ManagementModal.jsx';
import { enrollmentPermissions, facilityPermissions } from '../../Utils/memberManagement.js';
import { formatKoreanDate } from '../../Utils/noticePresentation.js';
import { roleLabel, roleOf } from '../../Utils/roles.js';
import { navigationHistory } from '../../Services/navigationHistory.js';
import Toast from '../../Components/Toast/Toast.jsx';
import './MyPage.css';

export default function MyPage({ profileOnly = false, initialView = 'activity' }) {
  return (
    <PortalLayout>
      <main className="portal-content my-page">
        <BackButton fallbackHref={profileOnly ? '#/mypage' : '#/main'} fallbackLabel={profileOnly ? '마이페이지' : '홈'} />
        <div className="portal-page-heading">
          <h1>{profileOnly ? '회원정보 관리' : '마이페이지'}</h1>
        </div>
        <MemberAccess allowOperator>
          {profileOnly ? <MemberProfile /> : <MemberDashboard initialView={initialView} />}
        </MemberAccess>
      </main>
    </PortalLayout>
  );
}

function MemberDashboard({ initialView = 'activity' }) {
  const { session, dashboard, ownedCenters } = useMyPage();
  const registered = useRegisteredCenters();
  const toast = useToast();
  const canManageCenter = roleOf(session.user) === 'CENTER_OPERATOR' || ownedCenters.length > 0;
  const [view, setView] = useState(() => {
    if (initialView === 'operator') return 'operator';
    return navigationHistory.isBackNavigation()
      ? navigationHistory.getViewState('mypage:view', 'activity')
      : 'activity';
  });
  const activeView = canManageCenter ? view : 'activity';

  function selectView(next) {
    setView(next);
    navigationHistory.setViewState('mypage:view', next);
  }

  async function handleUnregister(center) {
    try {
      await registered.unregister(center.id);
      toast.show(`${center.name} 등록을 해제했습니다.`, 'success');
    } catch (error) {
      toast.show(errorText(error, '센터 등록을 해제하지 못했습니다.'));
    }
  }

  return (
    <>
      <Toast notification={toast.notification} onClose={toast.close} />

      {canManageCenter && (
        <nav className="portal-panel my-top-tabs" aria-label="마이페이지 영역 전환">
          <button
            type="button"
            className={`portal-button${activeView === 'activity' ? ' portal-button-primary' : ''}`}
            aria-pressed={activeView === 'activity'}
            onClick={() => selectView('activity')}
          >
            내 활동 (마이페이지)
          </button>
          <button
            type="button"
            className={`portal-button${activeView === 'operator' ? ' portal-button-primary' : ''}`}
            aria-pressed={activeView === 'operator'}
            onClick={() => selectView('operator')}
          >
            내 센터 관리
          </button>
        </nav>
      )}

      {activeView === 'operator' ? (
        <div className="my-operator-section operator-page">
          <OperatorWorkspace embedded />
        </div>
      ) : (
        <>
          {session.isGuest && (
            <p className="my-page-notice" role="status">
              게스트 체험 모드입니다. 센터·내센터 등록이 가능하며, 로그아웃 시 등록한 데이터는 자동 삭제됩니다.
            </p>
          )}
          <section className="portal-panel my-profile">
            <div className="my-avatar"><PortalIcon name="user" /></div>
            <div>
              <p>{session.isGuest ? '게스트 체험 회원' : roleLabel(session.user)}</p>
              <h2>{session.user.displayName}님</h2>
            </div>
            {!session.isGuest && <a className="portal-button" href="#/mypage/profile">회원정보 관리</a>}
          </section>

          <section className="portal-panel my-registered-centers">
            <div className="my-section-title">
              <div>
                <h2>내가 등록한 센터</h2>
                <p className="my-registered-sub">수강신청·시설 대관·센터 일정·할인/혜택은 아래 등록한 센터 기준으로 표시됩니다.</p>
              </div>
              <div className="my-registered-header-actions">
                <span>{registered.items.length}곳</span>
                <a className="portal-button portal-button-primary" href="#/centers">센터 찾기/등록</a>
              </div>
            </div>
            {registered.loading ? (
              <p className="my-empty" role="status">등록한 센터 목록을 불러오고 있습니다.</p>
            ) : registered.items.length > 0 ? (
              <div className="my-registered-grid">
                {registered.items.map(center => (
                  <article className="my-registered-card" key={center.id}>
                    <div className="my-registered-card-top">
                      <span className={`my-status${center.status !== '운영 중' ? ' is-cancelled' : ''}`}>{center.status}</span>
                      {center.registeredAt && <small>등록일 {formatKoreanDate(center.registeredAt)}</small>}
                    </div>
                    <h3>{center.name}</h3>
                    <p className="my-registered-address">{center.address || center.region}</p>
                    {center.sports?.length > 0 && (
                      <ul className="my-registered-sports" aria-label="운영 종목">
                        {center.sports.map(item => <li key={item}>{item}</li>)}
                      </ul>
                    )}
                    <div className="my-registered-links">
                      <a className="portal-button" href={`#/centers/${encodeURIComponent(center.id)}`}>상세 보기</a>
                      <a className="portal-button" href="#/programs">수강신청</a>
                      <a className="portal-button" href="#/facilities">시설 대관</a>
                      <a className="portal-button" href="#/schedules">센터 일정</a>
                      <button
                        type="button"
                        className="portal-button my-unregister-btn"
                        disabled={registered.busyId === center.id}
                        onClick={() => void handleUnregister(center)}
                      >
                        {registered.busyId === center.id ? '해제 중...' : '등록 해제'}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="my-empty">
                <p>아직 등록한 센터가 없습니다. 센터 찾기/등록에서 이용할 센터를 먼저 등록해 주세요.</p>
                <a className="portal-button portal-button-primary" href="#/centers">센터 찾기/등록으로 이동</a>
              </div>
            )}
          </section>

          {dashboard.data?.storageError && <p className="my-page-notice" role="status">{dashboard.data.storageError}</p>}
          <QueryState query={dashboard} pendingText="회원 내역 API 연결을 준비 중입니다." emptyText="표시할 내역이 없습니다.">
            {data => (
              <MemberRecords
                key={session.user.id}
                enrollments={data.enrollments}
                facilities={data.facilities}
                consultations={data.consultations || []}
                canManage={MOCK_MODE ? session.isMock && data.isMock : session.source === 'server' && !data.isMock}
              />
            )}
          </QueryState>

          <section className="portal-panel my-center-registration">
            <div>
              <h2>내 센터 등록</h2>
              <p>운영하실 내 스포츠센터 정보를 작성하고 입점 등록 신청 상태를 확인할 수 있습니다.</p>
            </div>
            <a className="portal-button portal-button-primary" href="#/center-register">내 센터 등록 +</a>
          </section>

          {canManageCenter && (
            <section className="portal-panel my-center-registration">
              <div>
                <h2>내 센터 관리</h2>
                <p>승인된 본인 소유의 내 센터와 프로그램·시설을 바로 관리할 수 있습니다.</p>
              </div>
              <button type="button" className="portal-button portal-button-primary" onClick={() => selectView('operator')}>
                내 센터 관리 열기
              </button>
            </section>
          )}
          <MyCenterApplications />
        </>
      )}
    </>
  );
}

export function MemberRecords({ enrollments, facilities, consultations = [], canManage = false }) {
  const [courseHistory, setCourseHistory] = useState(false);
  const [facilityHistory, setFacilityHistory] = useState(false);
  const courses = historyRecords(enrollments, courseHistory);
  const bookings = historyRecords(facilities, facilityHistory);
  const consulting = historyRecords(courseConsultations(consultations, enrollments), courseHistory);
  const courseRecords = [...courses, ...consulting];
  const manager = useMemberManagement(enrollments, facilities, canManage);

  return (
    <>
      <Toast notification={manager.toast.notification} onClose={manager.toast.close} />
      {manager.message && <p className="my-management-feedback" role="status">{manager.message}</p>}
      <div className="my-records">
        <section className="portal-panel">
          <div className="my-section-title"><h2>내 수강·상담 현황</h2><RecordCount rows={courseRecords} /></div>
          <HistoryTabs label="수강·상담" history={courseHistory} onChange={setCourseHistory} />
          {courses.length ? (
            <div className="portal-table-wrap">
              <table className="portal-table">
                <thead><tr><th>예약번호</th><th>신청 유형</th><th>프로그램명</th><th>센터명</th><th>신청일</th><th>신청 상태</th><th>관리</th></tr></thead>
                <tbody>
                  {courses.map(item => {
                    const policy = enrollmentPermissions(item);
                    return (
                      <tr key={item.id}>
                        <td><ReservationNumber record={item} /></td>
                        <td>수강 신청</td>
                        <td>
                          {item.programName}
                          {!item.isLegacyFixture && (
                            <small className="my-management-reason">
                              첫 수업: {item.firstSessionDate || '일정 확인 중'} · 다음 수업: {item.nextSessionDate || '예정된 수업 없음'}
                            </small>
                          )}
                        </td>
                        <td>{item.centerName}</td>
                        <td>{item.appliedAt.includes('T') ? formatKoreanDate(item.appliedAt) : item.appliedAt}</td>
                        <td>
                          <span className={`my-status${item.status === '취소 완료' ? ' is-cancelled' : ''}`}>
                            {item.status.replace(/\s*\(예시\)$/, '')}
                          </span>
                          {isCancelledRecord(item) && (
                            <small className="my-management-reason">
                              취소 일시: {item.cancelledAt ? formatKoreanDate(item.cancelledAt) : '기록 없음 (이전 내역)'}
                            </small>
                          )}
                        </td>
                        <td>
                          <div className="my-management-cell">
                            <div className="my-management-buttons">
                              <button
                                type="button"
                                disabled={!canManage || !policy.canCancel || manager.pending}
                                onClick={() => manager.open('cancel-enrollment', item)}
                                aria-label={`${item.programName} 신청 취소`}
                              >
                                신청 취소
                              </button>
                            </div>
                            {!policy.canCancel && <small className="my-management-reason">{policy.reason}</small>}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="my-empty">{courseHistory ? '취소한 수강 신청이 없습니다.' : '신청한 프로그램이 없습니다.'}</p>
          )}
          <ConsultationRecords history={courseHistory} />
        </section>

        <section className="portal-panel">
          <div className="my-section-title"><h2>내 시설 예약</h2><RecordCount rows={bookings} /></div>
          <HistoryTabs label="시설 예약" history={facilityHistory} onChange={setFacilityHistory} />
          {bookings.length ? (
            <div className="portal-table-wrap">
              <table className="portal-table">
                <thead><tr><th>예약번호</th><th>신청 유형</th><th>시설명</th><th>센터명</th><th>예약 날짜 및 시간</th><th>예약 상태</th><th>관리</th></tr></thead>
                <tbody>
                  {bookings.map(item => {
                    const policy = facilityPermissions(item);
                    return (
                      <tr key={item.id}>
                        <td><ReservationNumber record={item} /></td>
                        <td>시설 예약</td>
                        <td>{item.facilityName}</td>
                        <td>{item.centerName}</td>
                        <td>
                          {item.date}<br />{item.time}
                          {item.isSimulatedChange && <small className="my-management-reason">변경 반영</small>}
                        </td>
                        <td>
                          <span className={`my-status${item.status === '예약 취소' ? ' is-cancelled' : ''}`}>
                            {item.status.replace(/\s*\(예시\)$/, '')}
                          </span>
                          {isCancelledRecord(item) && (
                            <small className="my-management-reason">
                              취소 일시: {item.cancelledAt ? formatKoreanDate(item.cancelledAt) : '기록 없음 (이전 내역)'}
                            </small>
                          )}
                        </td>
                        <td>
                          <div className="my-management-cell">
                            <div className="my-management-buttons">
                              <button
                                type="button"
                                disabled={!canManage || !policy.canEdit || manager.pending}
                                onClick={() => manager.open('edit-facility', item)}
                                aria-label={`${item.facilityName} 예약 변경`}
                              >
                                예약 변경
                              </button>
                              <button
                                type="button"
                                disabled={!canManage || !policy.canCancel || manager.pending}
                                onClick={() => manager.open('cancel-facility', item)}
                                aria-label={`${item.facilityName} 예약 취소`}
                              >
                                예약 취소
                              </button>
                            </div>
                            {!policy.canEdit && <small className="my-management-reason">{policy.reason}</small>}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="my-empty">{facilityHistory ? '취소한 시설 예약이 없습니다.' : '예약한 시설이 없습니다.'}</p>
          )}
        </section>
      </div>
      {manager.modal && <ManagementModal key={`${manager.modal.type}-${manager.modal.item.id}`} manager={manager} />}
    </>
  );
}

function HistoryTabs({ label, history, onChange }) {
  return (
    <div className="my-history-tabs" role="group" aria-label={`${label} 내역 분류`}>
      {[[false, '진행 중'], [true, '취소 내역']].map(([value, text]) => (
        <button key={text} type="button" className="portal-button" aria-pressed={history === value} onClick={() => onChange(value)}>
          {text}
        </button>
      ))}
    </div>
  );
}

function RecordCount({ rows }) {
  return <span>{rows.length}건</span>;
}
