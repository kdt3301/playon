import { useMemo, useState } from 'react';
import useQuery from '../../Hooks/useQuery.js';
import { errorText } from '../../Services/apiClient.js';
import {
  createCenterSchedule,
  deleteCenterSchedule,
  fetchCenterSchedules,
  updateCenterSchedule,
} from '../../Services/centerScheduleDiscountApi.js';
import { koreaToday, weekdayNames } from '../../Utils/programs.js';
import { monthCells, shiftMonth } from '../../Utils/schedules.js';
import {
  CENTER_SCHEDULE_TYPES,
  formatSchedulePeriod,
  parseMonthParts,
  scheduleTypeMeta,
  schedulesOnDate,
} from '../../Utils/centerSchedules.js';
import AiScheduleImportModal from './AiScheduleImportModal.jsx';
import './OperatorSchedules.css';

const loadSchedules = ({ id: params, signal }) => fetchCenterSchedules({ ...params, signal });

function emptyForm(date) {
  const day = date || koreaToday();
  return {
    id: null,
    scheduleType: 'HOLIDAY',
    title: '',
    startDate: day,
    endDate: day,
    memo: '',
  };
}

export default function OperatorSchedules({ centers, defaultCenterId = '' }) {
  const [selectedCenter, setSelectedCenter] = useState(defaultCenterId);
  const [month, setMonth] = useState(() => koreaToday().slice(0, 7));
  const [modal, setModal] = useState(null);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [formError, setFormError] = useState('');
  const [feedback, setFeedback] = useState('');

  const centerId = centers.some(c => c.id === selectedCenter) ? selectedCenter : (centers[0]?.id || '');
  const currentCenter = centers.find(c => c.id === centerId);
  const { year, month: monthNum } = useMemo(() => parseMonthParts(month), [month]);
  const queryParams = useMemo(() => ({ centerId, year, month: monthNum }), [centerId, year, monthNum]);
  const query = useQuery(loadSchedules, queryParams, { enabled: Boolean(centerId) });
  const items = useMemo(() => query.data?.items || [], [query.data]);
  const cells = useMemo(() => monthCells(month), [month]);

  function moveMonth(offset) {
    setMonth(prev => shiftMonth(prev, offset));
    setFeedback('');
  }

  function goToday() {
    setMonth(koreaToday().slice(0, 7));
    setFeedback('');
  }

  function openCreate(date = '') {
    const defaultDate = date || (month === koreaToday().slice(0, 7) ? koreaToday() : `${month}-01`);
    setModal(emptyForm(defaultDate));
    setFormError('');
  }

  function openEdit(item) {
    setModal({
      id: item.id,
      scheduleType: item.scheduleType,
      title: item.title,
      startDate: item.startDate,
      endDate: item.endDate,
      memo: item.memo || '',
    });
    setFormError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!modal || !centerId) return;
    if (!modal.title.trim()) {
      setFormError('일정 제목을 입력해 주세요.');
      return;
    }
    if (!modal.startDate || !modal.endDate) {
      setFormError('시작일과 종료일을 입력해 주세요.');
      return;
    }
    if (modal.startDate > modal.endDate) {
      setFormError('종료일은 시작일과 같거나 이후여야 합니다.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const payload = {
        scheduleType: modal.scheduleType,
        title: modal.title.trim(),
        startDate: modal.startDate,
        endDate: modal.endDate,
        memo: modal.memo.trim(),
      };
      if (modal.id) {
        await updateCenterSchedule(centerId, modal.id, payload);
        setFeedback('일정을 수정했습니다.');
      } else {
        await createCenterSchedule(centerId, payload);
        setFeedback('새 일정을 등록했습니다.');
      }
      setModal(null);
      query.reload();
    } catch (err) {
      setFormError(errorText(err, '일정을 저장하지 못했습니다.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(scheduleId) {
    if (!centerId || !scheduleId) return;
    if (!window.confirm('이 일정을 삭제할까요? 삭제 후에는 회원 달력에서도 즉시 제외됩니다.')) return;
    setDeleting(true);
    setFormError('');
    try {
      await deleteCenterSchedule(centerId, scheduleId);
      setModal(null);
      setFeedback('일정을 삭제했습니다.');
      query.reload();
    } catch (err) {
      setFormError(errorText(err, '일정을 삭제하지 못했습니다.'));
    } finally {
      setDeleting(false);
    }
  }

  const todayStr = koreaToday();

  return (
    <section className="portal-panel operator-schedules">
      <div className="operator-schedules-header">
        <div>
          <h2>센터 일정 관리</h2>
          <p className="operator-note">
            날짜 칸을 클릭해 휴관일·회원 접수·추첨·행사 일정을 등록하거나, 등록된 배지를 눌러 수정·삭제하세요.
          </p>
        </div>
        <div className="operator-header-actions">
          <button
            type="button"
            className="portal-button ai-action-button"
            onClick={() => { setFeedback(''); setAiModalOpen(true); }}
            disabled={!centerId}
          >
            AI 일정표 이미지로 자동 등록
          </button>
          <button type="button" className="portal-button portal-button-primary" onClick={() => openCreate()}>
            + 일정 등록
          </button>
        </div>
      </div>

      <div className="operator-schedules-toolbar">
        <label className="operator-selector">
          센터 선택
          <select value={centerId} onChange={e => { setSelectedCenter(e.target.value); setFeedback(''); }}>
            {centers.map(c => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>

        <div className="operator-schedules-month-nav">
          <button type="button" className="portal-button" onClick={() => moveMonth(-1)} aria-label="이전 달">‹</button>
          <button type="button" className="portal-button" onClick={goToday}>오늘</button>
          <button type="button" className="portal-button" onClick={() => moveMonth(1)} aria-label="다음 달">›</button>
          <strong aria-live="polite">{year}년 {monthNum}월</strong>
        </div>
      </div>

      <ul className="schedule-type-legend" aria-label="일정 유형 색상 안내">
        {CENTER_SCHEDULE_TYPES.map(type => (
          <li key={type.value}>
            <span className={`center-schedule-badge ${type.badgeClass}`}>{type.label}</span>
          </li>
        ))}
      </ul>

      {feedback && <p className="operator-feedback" role="status">{feedback}</p>}
      {query.status === 'error' && (
        <div className="query-state" role="alert">
          <p>{query.error?.message || '센터 일정을 불러오지 못했습니다.'}</p>
          <button type="button" className="portal-button" onClick={query.reload}>다시 시도</button>
        </div>
      )}

      <div className="operator-calendar-wrap">
        <div className="operator-calendar-weekdays" aria-hidden="true">
          {weekdayNames.map(day => <span key={day}>{day}</span>)}
        </div>
        <div className="operator-calendar-grid" aria-label={`${year}년 ${monthNum}월 센터 일정 달력`}>
          {cells.map(cell => {
            const dayItems = schedulesOnDate(items, cell.date);
            return (
              <div
                key={cell.date}
                role="button"
                tabIndex={0}
                className={`operator-calendar-cell${!cell.inMonth ? ' is-outside' : ''}${cell.date === todayStr ? ' is-today' : ''}`}
                aria-label={`${cell.date} 일정 ${dayItems.length}건, 클릭해 일정 등록`}
                onClick={() => openCreate(cell.date)}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openCreate(cell.date);
                  }
                }}
              >
                <div className="operator-calendar-day-head">
                  <span className="operator-calendar-day-num">{Number(cell.date.slice(-2))}</span>
                </div>
                <div className="operator-calendar-badges">
                  {dayItems.map(item => {
                    const meta = scheduleTypeMeta(item.scheduleType);
                    const isRange = item.startDate !== item.endDate;
                    const isStart = item.startDate === cell.date;
                    const isEnd = item.endDate === cell.date;
                    const rangeClass = isRange
                      ? (isStart ? ' is-range-start' : isEnd ? ' is-range-end' : ' is-range-mid')
                      : '';
                    return (
                      <button
                        key={`${item.id}-${cell.date}`}
                        type="button"
                        className={`center-schedule-badge ${meta.badgeClass}${rangeClass}`}
                        title={`${meta.label} · ${item.title} (${formatSchedulePeriod(item.startDate, item.endDate)})`}
                        onClick={e => {
                          e.stopPropagation();
                          openEdit(item);
                        }}
                      >
                        {item.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="operator-schedules-list">
        <h3>{year}년 {monthNum}월 등록 일정 목록 ({items.length}건)</h3>
        {query.status === 'loading' ? (
          <p className="operator-note">일정을 불러오고 있습니다...</p>
        ) : items.length === 0 ? (
          <p className="operator-schedules-empty">이 달에 등록된 공식 일정이 없습니다. 상단 &lsquo;+ 일정 등록&rsquo; 또는 달력 날짜를 클릭해 추가해 보세요.</p>
        ) : (
          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead>
                <tr>
                  <th>유형</th>
                  <th>일정명</th>
                  <th>기간</th>
                  <th>메모</th>
                  <th>관리</th>
                </tr>
              </thead>
              <tbody>
                {items.map(item => {
                  const meta = scheduleTypeMeta(item.scheduleType);
                  return (
                    <tr key={item.id}>
                      <td><span className={`center-schedule-badge ${meta.badgeClass}`}>{meta.label}</span></td>
                      <td><strong>{item.title}</strong></td>
                      <td className="operator-schedules-period">{formatSchedulePeriod(item.startDate, item.endDate)}</td>
                      <td>{item.memo || <span className="operator-schedules-muted">-</span>}</td>
                      <td>
                        <div className="operator-actions">
                          <button type="button" className="portal-button" onClick={() => openEdit(item)}>수정</button>
                          <button type="button" className="portal-button" onClick={() => handleDelete(item.id)} disabled={deleting}>삭제</button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modal && (
        <div
          className="operator-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="schedule-modal-title"
          onClick={() => !saving && !deleting && setModal(null)}
        >
          <div className="operator-modal-card" onClick={e => e.stopPropagation()}>
            <div className="operator-modal-head">
              <h3 id="schedule-modal-title">{modal.id ? '센터 일정 수정' : '센터 일정 등록'}</h3>
              <button
                type="button"
                className="operator-modal-close"
                aria-label="닫기"
                onClick={() => setModal(null)}
                disabled={saving || deleting}
              >
                ×
              </button>
            </div>
            <form className="operator-schedule-form" onSubmit={handleSubmit}>
              <label>
                일정 유형
                <select
                  value={modal.scheduleType}
                  onChange={e => setModal(prev => ({ ...prev, scheduleType: e.target.value }))}
                >
                  {CENTER_SCHEDULE_TYPES.map(type => (
                    <option key={type.value} value={type.value}>{type.label}</option>
                  ))}
                </select>
              </label>

              <label>
                일정 제목
                <input
                  type="text"
                  maxLength={150}
                  placeholder="예: 정기 휴관일, 신규회원 접수 기간"
                  value={modal.title}
                  onChange={e => setModal(prev => ({ ...prev, title: e.target.value }))}
                  required
                />
              </label>

              <div className="operator-schedule-dates">
                <label>
                  시작일
                  <input
                    type="date"
                    value={modal.startDate}
                    onChange={e => {
                      const nextStart = e.target.value;
                      setModal(prev => ({
                        ...prev,
                        startDate: nextStart,
                        endDate: prev.endDate && prev.endDate < nextStart ? nextStart : prev.endDate,
                      }));
                    }}
                    required
                  />
                </label>
                <label>
                  종료일
                  <input
                    type="date"
                    value={modal.endDate}
                    min={modal.startDate}
                    onChange={e => setModal(prev => ({ ...prev, endDate: e.target.value }))}
                    required
                  />
                </label>
              </div>

              <label>
                메모 (선택)
                <textarea
                  rows={3}
                  maxLength={2000}
                  placeholder="회원에게 안내할 세부 내용이나 유의사항을 입력해 주세요."
                  value={modal.memo}
                  onChange={e => setModal(prev => ({ ...prev, memo: e.target.value }))}
                />
              </label>

              {formError && <p className="operator-form-error" role="alert">{formError}</p>}

              <div className="operator-modal-footer">
                {modal.id && (
                  <button
                    type="button"
                    className="portal-button operator-danger-button"
                    disabled={saving || deleting}
                    onClick={() => handleDelete(modal.id)}
                  >
                    {deleting ? '삭제 중...' : '삭제'}
                  </button>
                )}
                <div className="operator-modal-footer-right">
                  <button type="button" className="portal-button" onClick={() => setModal(null)} disabled={saving || deleting}>
                    취소
                  </button>
                  <button type="submit" className="portal-button portal-button-primary" disabled={saving || deleting}>
                    {saving ? '저장 중...' : modal.id ? '수정 저장' : '일정 등록'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
      {aiModalOpen && centerId && (
        <AiScheduleImportModal
          centerId={centerId}
          centerName={currentCenter?.name || ''}
          defaultYear={year}
          defaultMonth={monthNum}
          onClose={() => setAiModalOpen(false)}
          onSaved={({ count, targetMonth, replaced }) => {
            setAiModalOpen(false);
            if (targetMonth && targetMonth !== month) {
              setMonth(targetMonth);
            }
            setFeedback(
              `AI 분석 결과 ${count}건의 일정을 달력에 ${replaced ? '교체 등록' : '일괄 등록'}했습니다.`,
            );
            query.reload();
          }}
        />
      )}
    </section>
  );
}
