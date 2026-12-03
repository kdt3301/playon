import { useMemo, useState } from 'react';
import useQuery from '../../Hooks/useQuery.js';
import { errorText } from '../../Services/apiClient.js';
import {
  createCenterDiscount,
  deleteCenterDiscount,
  fetchCenterDiscounts,
  saveCenterDiscountNote,
  updateCenterDiscount,
} from '../../Services/centerScheduleDiscountApi.js';
import AiDiscountImportModal from './AiDiscountImportModal.jsx';
import './OperatorDiscounts.css';

const loadDiscounts = ({ id: params, signal }) => fetchCenterDiscounts({ ...params, signal });

const emptyDraft = {
  targetGroup: '',
  discountRate: '',
  requiredDocs: '',
  isInstantDiscount: true,
  details: '',
};

export default function OperatorDiscounts({ centers, defaultCenterId = '' }) {
  const [selectedCenter, setSelectedCenter] = useState(defaultCenterId);
  const [adding, setAdding] = useState(false);
  const [newDraft, setNewDraft] = useState(emptyDraft);
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState(emptyDraft);
  const [noteDraft, setNoteDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [feedback, setFeedback] = useState('');

  const centerId = centers.some(c => c.id === selectedCenter) ? selectedCenter : (centers[0]?.id || '');
  const currentCenter = centers.find(c => c.id === centerId);
  const queryParams = useMemo(() => ({ centerId }), [centerId]);
  const query = useQuery(loadDiscounts, queryParams, { enabled: Boolean(centerId) });
  const items = useMemo(() => query.data?.items || [], [query.data]);
  const serverNote = query.data?.note ?? '';
  const noteText = noteDraft !== null ? noteDraft : serverNote;
  const noteDirty = noteDraft !== null && noteDraft !== serverNote;

  function handleCenterChange(nextId) {
    setSelectedCenter(nextId);
    setAdding(false);
    setEditingId(null);
    setErrorMsg('');
    setFeedback('');
    setNoteDraft(null);
  }

  function startAdd() {
    setAdding(true);
    setEditingId(null);
    setNewDraft(emptyDraft);
    setErrorMsg('');
  }

  function startEdit(row) {
    setAdding(false);
    setEditingId(row.id);
    setEditDraft({
      targetGroup: row.targetGroup,
      discountRate: row.discountRate,
      requiredDocs: row.requiredDocs || '',
      isInstantDiscount: Boolean(row.isInstantDiscount),
      details: row.details || '',
    });
    setErrorMsg('');
  }

  async function submitCreate() {
    if (!newDraft.targetGroup.trim() || !newDraft.discountRate.trim()) {
      setErrorMsg('대상자와 감면율은 필수 입력 항목입니다.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      await createCenterDiscount(centerId, {
        targetGroup: newDraft.targetGroup.trim(),
        discountRate: newDraft.discountRate.trim(),
        requiredDocs: newDraft.requiredDocs.trim(),
        isInstantDiscount: newDraft.isInstantDiscount,
        details: newDraft.details.trim(),
      });
      setAdding(false);
      setNewDraft(emptyDraft);
      setFeedback('할인 항목을 추가했습니다.');
      query.reload();
    } catch (err) {
      setErrorMsg(errorText(err, '할인 항목을 추가하지 못했습니다.'));
    } finally {
      setBusy(false);
    }
  }

  async function submitUpdate(discountId) {
    if (!editDraft.targetGroup.trim() || !editDraft.discountRate.trim()) {
      setErrorMsg('대상자와 감면율은 필수 입력 항목입니다.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      await updateCenterDiscount(centerId, discountId, {
        targetGroup: editDraft.targetGroup.trim(),
        discountRate: editDraft.discountRate.trim(),
        requiredDocs: editDraft.requiredDocs.trim(),
        isInstantDiscount: editDraft.isInstantDiscount,
        details: editDraft.details.trim(),
      });
      setEditingId(null);
      setFeedback('할인 항목을 수정했습니다.');
      query.reload();
    } catch (err) {
      setErrorMsg(errorText(err, '할인 항목을 수정하지 못했습니다.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(row) {
    if (!window.confirm(`"${row.targetGroup}" 할인 항목을 삭제할까요?`)) return;
    setBusy(true);
    setErrorMsg('');
    try {
      await deleteCenterDiscount(centerId, row.id);
      if (editingId === row.id) setEditingId(null);
      setFeedback('할인 항목을 삭제했습니다.');
      query.reload();
    } catch (err) {
      setErrorMsg(errorText(err, '할인 항목을 삭제하지 못했습니다.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveNote() {
    setSavingNote(true);
    setErrorMsg('');
    try {
      await saveCenterDiscountNote(centerId, noteText);
      setNoteDraft(null);
      setFeedback('추가 할인·혜택 안내 문구를 저장했습니다.');
      query.reload();
    } catch (err) {
      setErrorMsg(errorText(err, '추가 안내 문구를 저장하지 못했습니다.'));
    } finally {
      setSavingNote(false);
    }
  }

  return (
    <section className="portal-panel operator-discounts">
      <div className="operator-discounts-header">
        <div>
          <h2>할인·혜택 관리</h2>
          <p className="operator-note">
            표 형태로 감면 대상과 서류를 관리하고, 하단 자유 입력칸에 센터별 추가 할인·프로모션 안내를 작성할 수 있습니다.
          </p>
        </div>
        <div className="operator-header-actions">
          <button
            type="button"
            className="portal-button ai-action-button"
            onClick={() => { setErrorMsg(''); setAiModalOpen(true); }}
            disabled={busy || !centerId}
          >
            AI URL로 할인표 불러오기
          </button>
          <button type="button" className="portal-button portal-button-primary" onClick={startAdd} disabled={busy}>
            + 할인 항목 추가
          </button>
        </div>
      </div>

      <div className="operator-discounts-toolbar">
        <label className="operator-selector">
          센터 선택
          <select value={centerId} onChange={e => handleCenterChange(e.target.value)}>
            {centers.map(c => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>
        <span className="operator-discounts-count">등록된 할인 항목 {items.length}건</span>
      </div>

      {feedback && <p className="operator-feedback" role="status">{feedback}</p>}
      {errorMsg && <p className="operator-form-error" role="alert">{errorMsg}</p>}
      {query.status === 'error' && (
        <div className="query-state" role="alert">
          <p>{query.error?.message || '할인·혜택 정보를 불러오지 못했습니다.'}</p>
          <button type="button" className="portal-button" onClick={query.reload}>다시 시도</button>
        </div>
      )}

      <div className="portal-table-wrap operator-discounts-table-wrap">
        <table className="portal-table operator-discounts-table">
          <thead>
            <tr>
              <th>대상자</th>
              <th>감면율</th>
              <th>필요서류</th>
              <th>즉시감면 가능</th>
              <th>세부내용</th>
              <th>관리</th>
            </tr>
          </thead>
          <tbody>
            {adding && (
              <tr className="is-editing-row">
                <td>
                  <input
                    type="text"
                    aria-label="새 대상자"
                    placeholder="예: 국가유공자"
                    value={newDraft.targetGroup}
                    onChange={e => setNewDraft(prev => ({ ...prev, targetGroup: e.target.value }))}
                  />
                </td>
                <td>
                  <input
                    type="text"
                    aria-label="새 감면율"
                    placeholder="예: 50%"
                    value={newDraft.discountRate}
                    onChange={e => setNewDraft(prev => ({ ...prev, discountRate: e.target.value }))}
                  />
                </td>
                <td>
                  <input
                    type="text"
                    aria-label="새 필요서류"
                    placeholder="예: 국가유공자증"
                    value={newDraft.requiredDocs}
                    onChange={e => setNewDraft(prev => ({ ...prev, requiredDocs: e.target.value }))}
                  />
                </td>
                <td>
                  <select
                    aria-label="새 즉시감면 가능 여부"
                    value={newDraft.isInstantDiscount ? 'O' : '-'}
                    onChange={e => setNewDraft(prev => ({ ...prev, isInstantDiscount: e.target.value === 'O' }))}
                  >
                    <option value="O">O (가능)</option>
                    <option value="-">- (현장 확인)</option>
                  </select>
                </td>
                <td>
                  <input
                    type="text"
                    aria-label="새 세부내용"
                    placeholder="적용 조건 및 세부 안내"
                    value={newDraft.details}
                    onChange={e => setNewDraft(prev => ({ ...prev, details: e.target.value }))}
                  />
                </td>
                <td>
                  <div className="operator-actions">
                    <button type="button" className="portal-button portal-button-primary" onClick={submitCreate} disabled={busy}>
                      저장
                    </button>
                    <button type="button" className="portal-button" onClick={() => setAdding(false)} disabled={busy}>
                      취소
                    </button>
                  </div>
                </td>
              </tr>
            )}

            {items.map(row => (
              editingId === row.id ? (
                <tr key={row.id} className="is-editing-row">
                  <td>
                    <input
                      type="text"
                      aria-label="대상자 수정"
                      value={editDraft.targetGroup}
                      onChange={e => setEditDraft(prev => ({ ...prev, targetGroup: e.target.value }))}
                    />
                  </td>
                  <td>
                    <input
                      type="text"
                      aria-label="감면율 수정"
                      value={editDraft.discountRate}
                      onChange={e => setEditDraft(prev => ({ ...prev, discountRate: e.target.value }))}
                    />
                  </td>
                  <td>
                    <input
                      type="text"
                      aria-label="필요서류 수정"
                      value={editDraft.requiredDocs}
                      onChange={e => setEditDraft(prev => ({ ...prev, requiredDocs: e.target.value }))}
                    />
                  </td>
                  <td>
                    <select
                      aria-label="즉시감면 가능 여부 수정"
                      value={editDraft.isInstantDiscount ? 'O' : '-'}
                      onChange={e => setEditDraft(prev => ({ ...prev, isInstantDiscount: e.target.value === 'O' }))}
                    >
                      <option value="O">O (가능)</option>
                      <option value="-">- (현장 확인)</option>
                    </select>
                  </td>
                  <td>
                    <input
                      type="text"
                      aria-label="세부내용 수정"
                      value={editDraft.details}
                      onChange={e => setEditDraft(prev => ({ ...prev, details: e.target.value }))}
                    />
                  </td>
                  <td>
                    <div className="operator-actions">
                      <button type="button" className="portal-button portal-button-primary" onClick={() => submitUpdate(row.id)} disabled={busy}>
                        저장
                      </button>
                      <button type="button" className="portal-button" onClick={() => setEditingId(null)} disabled={busy}>
                        취소
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                <tr key={row.id}>
                  <td><strong>{row.targetGroup}</strong></td>
                  <td><span className="discount-rate-pill">{row.discountRate}</span></td>
                  <td>{row.requiredDocs || '-'}</td>
                  <td className="discount-instant-cell">
                    <span className={`discount-instant-badge${row.isInstantDiscount ? ' is-yes' : ''}`}>
                      {row.isInstantDiscount ? 'O' : '-'}
                    </span>
                  </td>
                  <td className="discount-details-cell">{row.details || '-'}</td>
                  <td>
                    <div className="operator-actions">
                      <button type="button" className="portal-button" onClick={() => startEdit(row)} disabled={busy}>
                        수정
                      </button>
                      <button type="button" className="portal-button" onClick={() => handleDelete(row)} disabled={busy}>
                        삭제
                      </button>
                    </div>
                  </td>
                </tr>
              )
            ))}

            {!adding && items.length === 0 && (
              <tr>
                <td colSpan={6} className="operator-discounts-empty-cell">
                  {query.status === 'loading'
                    ? '할인·혜택 목록을 불러오고 있습니다...'
                    : '등록된 할인 항목이 없습니다. 상단 "+ 할인 항목 추가" 버튼으로 새 행을 등록해 보세요.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="operator-discounts-note-box">
        <label htmlFor="operator-discount-note">
          <h3>추가 할인·혜택 안내</h3>
          <p className="operator-note">중복 할인 제한, 민간 센터 프로모션, 현장 결제 시 유의사항 등을 자유롭게 작성해 주세요.</p>
        </label>
        <textarea
          id="operator-discount-note"
          rows={4}
          maxLength={5000}
          placeholder="예: 모든 감면 혜택은 중복 적용이 불가하며, 현장 결제 시 증빙 서류와 신분증을 지참해 주세요."
          value={noteText}
          onChange={e => setNoteDraft(e.target.value)}
        />
        <div className="operator-discounts-note-actions">
          <span className="operator-note">{noteDirty ? '저장되지 않은 변경사항이 있습니다.' : '최신 안내 문구가 반영되어 있습니다.'}</span>
          <button
            type="button"
            className="portal-button portal-button-primary"
            onClick={handleSaveNote}
            disabled={savingNote || !centerId}
          >
            {savingNote ? '저장 중...' : '안내 문구 저장'}
          </button>
        </div>
      </div>

      {aiModalOpen && centerId && (
        <AiDiscountImportModal
          key={centerId}
          centerId={centerId}
          centerName={currentCenter?.name || ''}
          defaultUrl={currentCenter?.websiteUrl || ''}
          existingCount={items.length}
          onClose={() => setAiModalOpen(false)}
          onSaved={msg => {
            setAiModalOpen(false);
            setNoteDraft(null);
            setFeedback(msg);
            query.reload();
          }}
        />
      )}
    </section>
  );
}
