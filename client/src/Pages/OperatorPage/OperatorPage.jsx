import { MOCK_MODE } from '../../Services/apiClient.js';
import ApprovalRequestButton from '../../Components/Governance/ApprovalRequestButton.jsx';
import ApprovalRequests from '../../Components/Governance/ApprovalRequests.jsx';
import ConsultationRecords from '../../Components/Consultations/ConsultationRecords.jsx';
import ContentImage from '../../Components/ContentImage.jsx';
import AdminConfirm from '../../Components/AdminConfirm.jsx';
import { useEffect, useState } from 'react';
import { operatorListLabels, serverOperatorData } from '../../Services/serverOperatorData.js';
import PortalLayout from '../../Components/PortalLayout.jsx';
import ProgramEditor from '../../Components/ProgramEditor/ProgramEditor.jsx';
import useProgramData from '../../Hooks/useProgramData.js';
import useOperatorApplicants from '../../Hooks/useOperatorApplicants.js';
import QueryState from '../../Components/QueryState.jsx';
import OperatorFacilities from '../../Components/OperatorFacilities/OperatorFacilities.jsx';
import OperatorSchedules from '../../Components/OperatorSchedules/OperatorSchedules.jsx';
import OperatorDiscounts from '../../Components/OperatorDiscounts/OperatorDiscounts.jsx';
import OperatorCenterEditModal from '../../Components/OperatorCenterEditModal/OperatorCenterEditModal.jsx';
import { setProgramVisibility } from '../../Services/programApi.js';
import { loginNavigation } from '../../Services/loginNavigation.js';
import { navigationHistory } from '../../Services/navigationHistory.js';
import { mockAccounts } from '../../Data/MockAccounts.js';
import { roleOf } from '../../Utils/roles.js';
import { formatKoreanDate } from '../../Utils/noticePresentation.js';
import './OperatorPage.css';

// 상단 1차 탭: '프로그램 등록' 제거 → '프로그램 관리' 하위 상세 탭(프로그램 목록 | 프로그램 등록)으로 통합
const menus = [
  ['centers', '내 센터 관리'],
  ['programs', '프로그램 관리'],
  ['applicants', '신청자 관리'],
  ['facilities', '시설 관리'],
  ['schedules', '센터 일정 관리'],
  ['discounts', '할인·혜택 관리'],
  ['consultations', '상담 관리'],
  ['approvals', '승인 요청 현황'],
];

export default function OperatorPage() {
  return (
    <PortalLayout>
      <main className="portal-content operator-page">
        <OperatorWorkspace />
      </main>
    </PortalLayout>
  );
}

export function OperatorWorkspace({ initialTab = 'centers', admin = false, embedded = false }) {
  const data = useProgramData();
  const { session, ownedCenters, ownedPrograms } = data;
  const [search, setSearch] = useState('');
  const [centerFilter, setCenterFilter] = useState('');
  const [tab, setTab] = useState(() => (
    navigationHistory.isBackNavigation()
      ? navigationHistory.getViewState('operator:tab', initialTab)
      : initialTab
  ));
  const [programMode, setProgramMode] = useState('list'); // 'list' | 'create' | 'edit'
  const [editing, setEditing] = useState(null);
  const [editingCenter, setEditingCenter] = useState(null);
  const [presetCenterId, setPresetCenterId] = useState('');
  const [facilityPreset, setFacilityPreset] = useState({ key: 0, mode: 'list', centerId: '' });
  const [schedulePreset, setSchedulePreset] = useState({ key: 0, centerId: '' });
  const [discountPreset, setDiscountPreset] = useState({ key: 0, centerId: '' });
  const [statusAction, setStatusAction] = useState(null);
  const [message, setMessage] = useState('');

  // 서버 모드: 메뉴 전환 시 최신 운영 데이터 재조회
  useEffect(() => {
    if (!MOCK_MODE && !admin && serverOperatorData.getSnapshot()?.status === 'success') {
      void serverOperatorData.reload();
    }
  }, [tab, admin]);

  if (session.status === 'loading') return <p className="portal-panel">회원 정보를 확인하고 있습니다.</p>;
  if (!session.user) {
    return (
      <section className="portal-panel">
        <h1>내 센터 관리</h1>
        <p>로그인이 필요합니다.</p>
        <a href="#/login" onClick={() => loginNavigation.remember('#/operator')}>로그인</a>
      </section>
    );
  }
  if (MOCK_MODE ? !session.isMock : session.source !== 'server') {
    return (
      <section className="portal-panel">
        <h1>내 센터 관리</h1>
        <p>실제 운영자 권한과 프로그램 관리 API 연결을 준비 중입니다.</p>
      </section>
    );
  }
  if (!MOCK_MODE && !admin && data.operator?.status === 'loading') {
    return <p className="portal-panel">운영 정보를 불러오고 있습니다.</p>;
  }
  if (!MOCK_MODE && !admin && data.operator?.status === 'error') {
    return (
      <section className="portal-panel">
        <h1>내 센터 관리</h1>
        <p role="alert">{data.operator.error?.message || '운영 정보를 불러오지 못했습니다.'}</p>
      </section>
    );
  }
  if (!['USER', 'CENTER_OPERATOR', ...(admin ? ['ADMIN'] : [])].includes(roleOf(session.user)) || !ownedCenters.length) {
    return (
      <section className="portal-panel">
        {!embedded && <h1>내 센터 관리</h1>}
        <p>본인 소유의 승인된 내 센터가 있어야 프로그램과 시설을 관리할 수 있습니다. 승인 대기·반려·운영 중지 센터는 관리 대상에서 제외됩니다.</p>
        <div className="operator-actions">
          <a className="portal-button portal-button-primary" href="#/center-register">내 센터 등록 신청</a>
          <a className="portal-button" href="#/main">홈으로 돌아가기</a>
        </div>
        <ApprovalRequests />
      </section>
    );
  }

  function navigate(next) {
    setTab(next);
    navigationHistory.setViewState('operator:tab', next);
    setProgramMode('list');
    setEditing(null);
    setPresetCenterId('');
    if (next === 'facilities') {
      setFacilityPreset(prev => ({ key: prev.key + 1, mode: 'list', centerId: '' }));
    }
    setMessage('');
  }

  function openProgramCreateFor(centerId = '') {
    setTab('programs');
    navigationHistory.setViewState('operator:tab', 'programs');
    setProgramMode('create');
    setEditing(null);
    setPresetCenterId(centerId);
    setMessage('');
  }

  function openFacilityCreateFor(centerId = '') {
    setTab('facilities');
    navigationHistory.setViewState('operator:tab', 'facilities');
    setFacilityPreset(prev => ({ key: prev.key + 1, mode: 'create', centerId }));
    setMessage('');
  }

  function openSchedulesFor(centerId = '') {
    setTab('schedules');
    navigationHistory.setViewState('operator:tab', 'schedules');
    setSchedulePreset(prev => ({ key: prev.key + 1, centerId }));
    setMessage('');
  }

  function openDiscountsFor(centerId = '') {
    setTab('discounts');
    navigationHistory.setViewState('operator:tab', 'discounts');
    setDiscountPreset(prev => ({ key: prev.key + 1, centerId }));
    setMessage('');
  }

  const visiblePrograms = ownedPrograms.filter(row => (
    (!centerFilter || row.centerId === centerFilter)
    && `${row.name} ${row.centerName}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
  ));
  const currentEditing = editing ? ownedPrograms.find(row => row.id === editing && !row.deleted) : null;

  return (
    <div className="operator-workspace">
      {!embedded && <h1>{admin ? '전체 프로그램 운영 관리' : '내 센터 관리'}</h1>}
      <p className="operator-note">
        {MOCK_MODE
          ? '개발용 Mock 운영 화면입니다. 실제 서버 등록·이미지 업로드·결제·운영 권한 인증은 수행하지 않습니다.'
          : '프로그램·시설의 활성화(공개)와 비활성화(비공개)는 운영자가 즉시 전환할 수 있으며, 센터 신규 입점과 센터 삭제는 홈페이지 관리자 승인 후 반영됩니다. 이용 요금은 센터 방문 시 현장 결제로 진행됩니다.'}
      </p>
      {!MOCK_MODE && !admin && Object.keys(data.operator?.failed || {}).length > 0 && (
        <p className="portal-panel" role="alert">
          일부 정보를 불러오지 못했습니다: {Object.keys(data.operator.failed).map(name => operatorListLabels[name] || name).join(', ')}. 메뉴를 다시 눌러 새로 불러와 주세요.
        </p>
      )}
      <nav className="operator-menu" aria-label="내 센터 운영 메뉴">
        {menus.filter(([key]) => !admin || key !== 'consultations').map(([key, label]) => (
          <button
            className={`portal-button${tab === key ? ' portal-button-primary' : ''}`}
            type="button"
            key={key}
            onClick={() => navigate(key)}
            aria-pressed={tab === key}
          >
            {admin && key === 'centers' ? '전체 센터 관리' : label}
          </button>
        ))}
      </nav>
      {data.state.storageError && <p role="alert">{data.state.storageError}</p>}

      {tab === 'centers' && (
        <>
          {message && <p className="operator-feedback" role="status">{message}</p>}
          <div className="portal-data-grid">
            {ownedCenters.map(center => (
              <section key={center.id} className="portal-panel">
                <h2>{center.name}</h2>
                <p>
                  {center.address}
                  {center.detailAddress ? ` ${center.detailAddress}` : ''}
                </p>
                <p>{center.sports.join(' · ')}</p>
                {center.websiteUrl && (
                  <p className="operator-note">
                    공식 홈페이지:{' '}
                    <a href={center.websiteUrl} target="_blank" rel="noopener noreferrer">
                      {center.websiteUrl}
                    </a>
                  </p>
                )}
                <div className="operator-actions center-card-actions">
                  <ApprovalRequestButton kind="center" row={center} />
                  <a className="portal-button" href={`#/centers/${encodeURIComponent(center.id)}`}>센터 상세</a>
                  {!MOCK_MODE && (
                    <button type="button" className="portal-button" onClick={() => { setMessage(''); setEditingCenter(center); }}>
                      정보 수정
                    </button>
                  )}
                  <button type="button" className="portal-button" onClick={() => openProgramCreateFor(center.id)}>
                    프로그램 등록
                  </button>
                  <button type="button" className="portal-button" onClick={() => openFacilityCreateFor(center.id)}>
                    시설 등록
                  </button>
                  <button type="button" className="portal-button" onClick={() => openSchedulesFor(center.id)}>
                    일정 관리
                  </button>
                  <button type="button" className="portal-button" onClick={() => openDiscountsFor(center.id)}>
                    할인·혜택
                  </button>
                </div>
              </section>
            ))}
          </div>
          {editingCenter && (
            <OperatorCenterEditModal
              key={editingCenter.id}
              center={editingCenter}
              onClose={() => setEditingCenter(null)}
              onSaved={updated => {
                setEditingCenter(null);
                setMessage(`"${updated?.name || editingCenter.name}" 센터 정보를 저장했습니다.`);
                if (!MOCK_MODE) void serverOperatorData.reload();
              }}
            />
          )}
        </>
      )}

      {tab === 'programs' && (
        <>
          <nav className="operator-actions" aria-label="프로그램 관리 메뉴">
            <button
              type="button"
              className={`portal-button${programMode === 'list' ? ' portal-button-primary' : ''}`}
              aria-pressed={programMode === 'list'}
              onClick={() => { setProgramMode('list'); setEditing(null); setMessage(''); }}
            >
              프로그램 목록
            </button>
            <button
              type="button"
              className={`portal-button${programMode === 'create' ? ' portal-button-primary' : ''}`}
              aria-pressed={programMode === 'create'}
              onClick={() => { setProgramMode('create'); setEditing(null); setPresetCenterId(''); setMessage(''); }}
            >
              프로그램 등록
            </button>
          </nav>

          {programMode === 'create' ? (
            <ProgramEditor
              key={`create-${presetCenterId}`}
              centers={ownedCenters}
              defaultCenterId={presetCenterId}
              onCancel={() => { setProgramMode('list'); setPresetCenterId(''); }}
              onSaved={() => {
                setProgramMode('list');
                setPresetCenterId('');
                setMessage('프로그램을 저장했습니다. 공개 상태는 프로그램 목록에서 언제든 즉시 전환할 수 있습니다.');
              }}
            />
          ) : programMode === 'edit' && currentEditing ? (
            <ProgramEditor
              key={currentEditing.id}
              program={currentEditing}
              centers={ownedCenters}
              onCancel={() => { setEditing(null); setProgramMode('list'); }}
              onSaved={() => {
                setEditing(null);
                setProgramMode('list');
                setMessage('프로그램을 수정했습니다.');
              }}
            />
          ) : (
            <section className="portal-panel">
              <h2>프로그램 관리</h2>
              <div className="operator-actions program-management-toolbar">
                <label>프로그램 검색
                  <input type="search" value={search} onChange={event => setSearch(event.target.value)} />
                </label>
                <label>센터
                  <select value={centerFilter} onChange={event => setCenterFilter(event.target.value)}>
                    <option value="">전체 센터</option>
                    {ownedCenters.map(center => <option key={center.id} value={center.id}>{center.name}</option>)}
                  </select>
                </label>
                <button className="portal-button portal-button-primary" type="button" onClick={() => openProgramCreateFor(centerFilter)}>
                  프로그램 등록
                </button>
              </div>
              {ownedPrograms.length ? (
                <div className="portal-table-wrap">
                  <table className="portal-table">
                    <thead>
                      <tr><th>프로그램 / 센터</th><th>일정</th><th>신청 / 정원</th><th>공개 / 모집 상태</th><th>관리</th></tr>
                    </thead>
                    <tbody>
                      {visiblePrograms.map(program => (
                        <tr key={program.id}>
                          <td>
                            <ContentImage
                              src={program.imageUrl}
                              alt={`${program.name} 대표 이미지`}
                              className="operator-program-image"
                              fallback={<span>이미지 준비 중</span>}
                            />
                            {program.name}<br />{program.centerName}
                          </td>
                          <td>{program.schedule}</td>
                          <td>{program.applicantCount} / {program.capacity}</td>
                          <td>
                            <strong>
                              {program.deleted
                                ? '삭제됨'
                                : program.restricted
                                  ? '관리자 제한 중'
                                  : program.publicVisible
                                    ? '활성화 (공개)'
                                    : '비활성화 (비공개)'}
                            </strong>
                            <br />
                            <small>{program.applicationStatus}</small>
                          </td>
                          <td>
                            <div className="operator-actions">
                              {!program.deleted && (
                                <a className="portal-button" href={`#/programs/${encodeURIComponent(program.id)}`}>상세 보기</a>
                              )}
                              <button
                                type="button"
                                className="portal-button"
                                disabled={program.deleted}
                                onClick={() => { setEditing(program.id); setProgramMode('edit'); }}
                              >
                                수정
                              </button>
                              <button
                                type="button"
                                className={`portal-button${program.publicVisible ? '' : ' portal-button-primary'}`}
                                disabled={program.deleted || program.restricted}
                                onClick={() => setStatusAction(program)}
                              >
                                {program.restricted ? '관리자 제한 중' : program.publicVisible ? '비활성화' : '활성화'}
                              </button>
                              <button type="button" className="portal-button" onClick={() => navigate('applicants')}>
                                신청자 관리
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {!visiblePrograms.length && <tr><td colSpan={5}>검색 결과가 없습니다.</td></tr>}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p>등록된 프로그램이 없습니다.</p>
              )}
            </section>
          )}
        </>
      )}

      {tab === 'approvals' && <ApprovalRequests />}
      {tab === 'consultations' && !admin && <ConsultationRecords operator />}
      {tab === 'applicants' && <Applicants programs={ownedPrograms} />}
      {tab === 'facilities' && (
        <OperatorFacilities
          key={facilityPreset.key}
          centers={ownedCenters}
          admin={admin}
          initialMode={facilityPreset.mode}
          defaultCenterId={facilityPreset.centerId}
        />
      )}
      {tab === 'schedules' && (
        <OperatorSchedules
          key={schedulePreset.key}
          centers={ownedCenters}
          defaultCenterId={schedulePreset.centerId}
        />
      )}
      {tab === 'discounts' && (
        <OperatorDiscounts
          key={discountPreset.key}
          centers={ownedCenters}
          defaultCenterId={discountPreset.centerId}
        />
      )}
      {message && <p className="operator-feedback" role="status">{message}</p>}

      {statusAction && (
        <AdminConfirm
          title={`프로그램 ${statusAction.publicVisible ? '비활성화' : '활성화'}`}
          description={
            statusAction.publicVisible
              ? `${statusAction.name}을(를) 비활성화(비공개)할까요? 수강신청 목록, 홈 인기 프로그램, 센터 일정에서 즉시 숨겨지며 기존 신청 내역은 유지됩니다.`
              : `${statusAction.name}을(를) 활성화(공개)할까요? 등록 회원에게 수강신청 목록, 홈 인기 프로그램, 센터 일정에 즉시 노출됩니다.`
          }
          confirmLabel={statusAction.publicVisible ? '비활성화' : '활성화'}
          onConfirm={async () => {
            await setProgramVisibility(statusAction.id, !statusAction.publicVisible);
            setMessage(
              statusAction.publicVisible
                ? `${statusAction.name} 프로그램을 비활성화했습니다. 사용자 목록에서 즉시 숨겨졌습니다.`
                : `${statusAction.name} 프로그램을 활성화했습니다. 사용자 목록에 즉시 노출됩니다.`,
            );
          }}
          onClose={() => setStatusAction(null)}
        />
      )}
    </div>
  );
}

function Applicants({ programs }) {
  const [selected, setSelected] = useState('');
  const id = programs.some(row => row.id === selected) ? selected : programs[0]?.id;
  const program = programs.find(row => row.id === id);
  const query = useOperatorApplicants(id);
  return (
    <section className="portal-panel">
      <h2>프로그램 신청자 관리</h2>
      <label className="operator-selector">프로그램 선택
        <select value={id || ''} onChange={event => setSelected(event.target.value)}>
          <option value="">선택해 주세요</option>
          {programs.map(row => <option key={row.id} value={row.id}>{row.name}{row.deleted ? ' (삭제됨)' : ''}</option>)}
        </select>
      </label>
      {program && <p>모집 정원 {program.capacity}명 · 현재 신청 {program.applicantCount}명</p>}
      <QueryState query={query} pendingText="신청자 조회를 준비 중입니다." emptyText="신청 내역이 없습니다.">
        {rows => (
          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead><tr><th>프로그램</th><th>신청 회원</th><th>신청일</th><th>상태</th></tr></thead>
              <tbody>
                {rows.map(row => (
                  <tr key={row.id}>
                    <td>{program.name}</td>
                    <td>
                      {MOCK_MODE
                        ? <>{mockAccounts.find(user => user.id === row.memberId)?.displayName || '가상 테스트 회원'}<br /><small>{row.memberId}</small></>
                        : <>{row.member?.displayName || '회원'}<br /><small>{row.member?.phone || '연락처 없음'}</small></>}
                    </td>
                    <td>{formatKoreanDate(row.appliedAt)}</td>
                    <td>{row.status}</td>
                  </tr>
                ))}
                {!rows.length && <tr><td colSpan={4}>신청 내역이 없습니다.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </QueryState>
    </section>
  );
}
