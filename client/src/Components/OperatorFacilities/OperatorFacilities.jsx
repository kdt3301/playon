import '../Governance/ContentManagement.css';
import ReservationNumber from '../ReservationNumber.jsx';
import ContentImage from '../ContentImage.jsx';
import { useMemo, useState } from 'react';
import useProgramData from '../../Hooks/useProgramData.js';
import useQuery from '../../Hooks/useQuery.js';
import useApiAction from '../../Hooks/useApiAction.js';
import { programStore } from '../../Services/programState.js';
import { MOCK_MODE } from '../../Services/apiClient.js';
import {
  getOwnedFacilityReservations,
  getOwnedFacilityBlocks,
  blockFacility,
  unblockFacility,
  setFacilityVisibility,
} from '../../Services/facilityApi.js';
import FacilityEditor from '../FacilityEditor/FacilityEditor.jsx';
import AdminConfirm from '../AdminConfirm.jsx';
import QueryState from '../QueryState.jsx';
import { koreaToday } from '../../Utils/programs.js';
import './OperatorFacilities.css';

const loadDetails = async ({ id: request }) => (
  request.id
    ? {
      reservations: await getOwnedFacilityReservations(request.id),
      blocks: await getOwnedFacilityBlocks(request.id),
    }
    : { reservations: [], blocks: [] }
);

export default function OperatorFacilities({
  centers,
  admin = false,
  initialMode = 'list',
  defaultCenterId = '',
}) {
  const data = useProgramData();
  const rows = MOCK_MODE ? programStore.getOwnedFacilities(data.session.user) : data.operator?.facilities || [];
  const [mode, setMode] = useState(initialMode);
  const [editing, setEditing] = useState(null);
  const [selected, setSelected] = useState('');
  const [message, setMessage] = useState('');
  const [statusAction, setStatusAction] = useState(null);
  const [search, setSearch] = useState('');
  const [centerFilter, setCenterFilter] = useState('');

  const visibleRows = rows.filter(row => (
    (!centerFilter || row.centerId === centerFilter)
    && row.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
  ));
  const current = rows.find(row => row.id === editing);

  function saved() {
    setMode('list');
    setEditing(null);
    setMessage('시설 정보를 저장했습니다. 공개 상태는 시설 목록에서 언제든 즉시 전환할 수 있습니다.');
  }

  return (
    <>
      <nav className="operator-actions" aria-label="시설 관리 메뉴">
        <button
          type="button"
          className={`portal-button${mode === 'list' ? ' portal-button-primary' : ''}`}
          aria-pressed={mode === 'list'}
          onClick={() => { setMode('list'); setEditing(null); setMessage(''); }}
        >
          시설 목록
        </button>
        <button
          type="button"
          className={`portal-button${mode === 'create' ? ' portal-button-primary' : ''}`}
          aria-pressed={mode === 'create'}
          onClick={() => { setMode('create'); setEditing(null); setMessage(''); }}
        >
          시설 등록
        </button>
        <button
          type="button"
          className={`portal-button${mode === 'reservations' ? ' portal-button-primary' : ''}`}
          aria-pressed={mode === 'reservations'}
          onClick={() => { setMode('reservations'); setMessage(''); }}
        >
          예약·차단 현황
        </button>
      </nav>

      {mode === 'create' || mode === 'edit' ? (
        <FacilityEditor
          key={mode === 'create' ? `create-${defaultCenterId}` : editing}
          facility={mode === 'edit' ? current : null}
          centers={mode === 'create' ? centers.filter(center => center.approvalStatus === 'APPROVED') : centers}
          defaultCenterId={mode === 'create' ? defaultCenterId : ''}
          onSaved={saved}
          onCancel={() => setMode('list')}
        />
      ) : mode === 'reservations' ? (
        <FacilityReservations rows={rows} selected={selected} setSelected={setSelected} />
      ) : (
        <section className="portal-panel facility-management-list">
          <h2>{admin ? '전체 시설 목록' : '내 시설 목록'}</h2>
          <div className="content-filters">
            <label>시설 검색
              <input type="search" value={search} onChange={event => setSearch(event.target.value)} />
            </label>
            <label>센터
              <select value={centerFilter} onChange={event => setCenterFilter(event.target.value)}>
                <option value="">전체 센터</option>
                {centers.map(center => <option key={center.id} value={center.id}>{center.name}</option>)}
              </select>
            </label>
          </div>
          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead>
                <tr><th>시설명 / 센터</th><th>시간 / 요금</th><th>상태</th><th>관리</th></tr>
              </thead>
              <tbody>
                {visibleRows.map(row => (
                  <tr key={row.id}>
                    <td>
                      <ContentImage
                        src={row.imageUrl}
                        alt={`${row.name} 대표 이미지`}
                        className="operator-program-image"
                        fallback={<span className="operator-program-image facility-management-empty">시설 이미지 준비 중</span>}
                      />
                      {row.name}<br />{row.centerName}
                    </td>
                    <td>
                      {row.openTime} ~ {row.closeTime}<br />
                      시간당 {Number(row.hourlyFee).toLocaleString('ko-KR')}원
                    </td>
                    <td>
                      {row.restricted
                        ? '관리자 제한 중'
                        : !row.publicVisible
                          ? '비활성화 (비공개)'
                          : row.managementStatus === 'PAUSED'
                            ? '활성화 · 예약 중단'
                            : '활성화 (공개)'}
                    </td>
                    <td>
                      <div className="operator-actions">
                        <button
                          type="button"
                          className="portal-button"
                          disabled={row.deleted}
                          onClick={() => { setEditing(row.id); setMode('edit'); }}
                        >
                          수정
                        </button>
                        <button
                          type="button"
                          className={`portal-button${row.publicVisible ? '' : ' portal-button-primary'}`}
                          disabled={row.deleted || row.restricted}
                          onClick={() => setStatusAction(row)}
                        >
                          {row.restricted ? '관리자 제한 중' : row.publicVisible ? '비활성화' : '활성화'}
                        </button>
                        <button
                          type="button"
                          className="portal-button"
                          onClick={() => { setSelected(row.id); setMode('reservations'); }}
                        >
                          예약 현황
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!visibleRows.length && <tr><td colSpan={4}>등록된 시설이 없습니다.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {message && <p className="operator-feedback" role="status">{message}</p>}

      {statusAction && (
        <AdminConfirm
          title={`시설 ${statusAction.publicVisible ? '비활성화' : '활성화'}`}
          description={
            statusAction.publicVisible
              ? `${statusAction.name}을(를) 비활성화(비공개)할까요? 시설 대관 목록과 센터 일정에서 즉시 숨겨지며, 기존 예약 내역은 유지됩니다.`
              : `${statusAction.name}을(를) 활성화(공개)할까요? 등록 회원에게 시설 대관 목록과 센터 일정에 즉시 노출됩니다.`
          }
          confirmLabel={statusAction.publicVisible ? '비활성화' : '활성화'}
          onConfirm={async () => {
            await setFacilityVisibility(statusAction.id, !statusAction.publicVisible);
            setMessage(
              statusAction.publicVisible
                ? `${statusAction.name} 시설을 비활성화했습니다. 사용자 목록에서 즉시 숨겨졌습니다.`
                : `${statusAction.name} 시설을 활성화했습니다. 사용자 목록에 즉시 노출됩니다.`,
            );
          }}
          onClose={() => setStatusAction(null)}
        />
      )}
    </>
  );
}

function FacilityReservations({ rows, selected, setSelected }) {
  const data = useProgramData();
  const id = rows.some(row => row.id === selected) ? selected : rows[0]?.id || '';
  const resource = rows.find(row => row.id === id);
  const [draft, setDraft] = useState({ date: koreaToday(), startTime: '', endTime: '' });
  const [removing, setRemoving] = useState(null);
  const action = useApiAction();
  const request = useMemo(() => ({ id, viewer: data.session.user?.id, revision: data.state }), [id, data.session.user?.id, data.state]);
  const query = useQuery(loadDetails, request);

  function change(event) {
    setDraft({ ...draft, [event.target.name]: event.target.value });
  }
  async function submit(event) {
    event.preventDefault();
    await action.run(blockFacility, { id, draft });
  }

  return (
    <section className="portal-panel">
      <h2>시설 예약·차단 현황</h2>
      <label className="operator-selector">내 시설
        <select value={id} onChange={event => setSelected(event.target.value)}>
          <option value="">선택해 주세요</option>
          {rows.map(row => <option key={row.id} value={row.id}>{row.name}{row.deleted ? ' (비공개)' : ''}</option>)}
        </select>
      </label>
      <QueryState query={query} emptyText="예약 정보가 없습니다.">
        {details => (
          <>
            <div className="portal-table-wrap">
              <table className="portal-table">
                <thead>
                  <tr><th>예약 번호</th><th>{MOCK_MODE ? '회원 식별자' : '예약 회원 / 연락처'}</th><th>날짜 / 시간</th><th>상태 / 예상 요금</th></tr>
                </thead>
                <tbody>
                  {details.reservations.map(row => (
                    <tr key={row.id}>
                      <td><ReservationNumber record={row} linked={false} /></td>
                      <td>
                        {MOCK_MODE
                          ? row.memberId
                          : <>{row.member?.displayName || '회원'}<br /><small>{row.member?.phone || '연락처 없음'}</small></>}
                      </td>
                      <td>{row.date}<br />{row.time}</td>
                      <td>
                        {row.status}<br />
                        {row.estimatedFee === undefined ? '요금 확인 중' : `${row.estimatedFee.toLocaleString('ko-KR')}원 (현장 결제)`}
                      </td>
                    </tr>
                  ))}
                  {!details.reservations.length && <tr><td colSpan={4}>예약 내역이 없습니다.</td></tr>}
                </tbody>
              </table>
            </div>
            <h3>예약 불가 시간 설정</h3>
            <p>기존 확정·대기 예약과 겹치는 시간은 차단할 수 없습니다. 시설의 예약 단위에 맞춰 선택해 주세요.</p>
            <form className="facility-block-form" onSubmit={submit}>
              <fieldset disabled={action.pending || !id || resource?.deleted}>
                <legend>차단할 날짜 및 시간</legend>
                <label>날짜<input name="date" type="date" min={koreaToday()} value={draft.date} onChange={change} required /></label>
                <label>시작<input name="startTime" type="time" value={draft.startTime} onChange={change} required /></label>
                <label>종료<input name="endTime" type="time" value={draft.endTime} onChange={change} required /></label>
                <button className="portal-button" type="submit">차단 저장</button>
              </fieldset>
            </form>
            <ul className="facility-block-list">
              {details.blocks.map(row => (
                <li key={row.id}>
                  {row.date} {row.startTime} ~ {row.endTime}
                  <button className="portal-button" type="button" onClick={() => setRemoving(row)}>차단 해제</button>
                </li>
              ))}
            </ul>
          </>
        )}
      </QueryState>
      {action.message && <p role="status">{action.message}</p>}
      {removing && (
        <AdminConfirm
          title="차단 시간 해제"
          description={`${removing.date} ${removing.startTime} ~ ${removing.endTime} 차단을 해제할까요?`}
          onConfirm={() => action.run(unblockFacility, { id, blockId: removing.id })}
          onClose={() => setRemoving(null)}
        />
      )}
    </section>
  );
}
