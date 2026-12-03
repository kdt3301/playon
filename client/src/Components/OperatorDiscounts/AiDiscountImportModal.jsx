import { useState } from 'react';
import { errorText } from '../../Services/apiClient.js';
import {
  bulkSaveCenterDiscounts,
  parseCenterDiscountsFromUrl,
  saveCenterDiscountNote,
} from '../../Services/centerScheduleDiscountApi.js';

let rowSeq = 1;
function makePreviewRow(raw = {}) {
  rowSeq += 1;
  return {
    key: `ai-disc-${rowSeq}`,
    targetGroup: raw.target_group ?? raw.targetGroup ?? '',
    discountRate: raw.discount_rate ?? raw.discountRate ?? '',
    requiredDocs: raw.required_docs ?? raw.requiredDocs ?? '',
    isInstantDiscount: Boolean(raw.is_instant_discount ?? raw.isInstantDiscount ?? false),
    details: raw.details ?? '',
  };
}

export default function AiDiscountImportModal({
  centerId,
  centerName,
  defaultUrl = '',
  existingCount,
  onSaved,
  onClose,
}) {
  const [url, setUrl] = useState(defaultUrl || '');
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [analyzed, setAnalyzed] = useState(false);
  const [sourceUrl, setSourceUrl] = useState('');
  const [rows, setRows] = useState([]);
  const [note, setNote] = useState('');
  const [saveMode, setSaveMode] = useState(existingCount > 0 ? 'append' : 'replace');
  const [warnings, setWarnings] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleAnalyze(event) {
    event?.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) {
      setErrorMsg('분석할 센터 홈페이지 할인·감면 안내 URL을 입력해 주세요.');
      return;
    }
    if (!/^https?:\/\//i.test(trimmed)) {
      setErrorMsg('http:// 또는 https://로 시작하는 전체 웹페이지 주소를 입력해 주세요.');
      return;
    }

    setAnalyzing(true);
    setErrorMsg('');
    setWarnings([]);
    try {
      const res = await parseCenterDiscountsFromUrl(centerId, trimmed);
      const nextRows = Array.isArray(res?.items) ? res.items.map(makePreviewRow) : [];
      setRows(nextRows);
      setNote(res?.note || '');
      setSourceUrl(res?.sourceUrl || trimmed);
      setWarnings(Array.isArray(res?.warnings) ? res.warnings : []);
      setAnalyzed(true);
    } catch (err) {
      setErrorMsg(errorText(err, '웹페이지 분석에 실패했습니다. URL을 확인하거나 잠시 후 다시 시도해 주세요.'));
    } finally {
      setAnalyzing(false);
    }
  }

  function updateRow(key, field, value) {
    setRows(prev => prev.map(row => (row.key === key ? { ...row, [field]: value } : row)));
  }

  function removeRow(key) {
    setRows(prev => prev.filter(row => row.key !== key));
  }

  function addBlankRow() {
    setRows(prev => [...prev, makePreviewRow()]);
  }

  async function handleConfirmSave() {
    if (!centerId) return;
    if (rows.length === 0 && !note.trim()) {
      setErrorMsg('저장할 할인 항목 또는 추가 안내 문구가 없습니다. 행을 추가하거나 다시 분석해 주세요.');
      return;
    }
    const invalidIdx = rows.findIndex(r => !r.targetGroup.trim() || !r.discountRate.trim());
    if (invalidIdx >= 0) {
      setErrorMsg(`${invalidIdx + 1}번째 행의 대상자와 감면율을 모두 입력해 주세요. (불필요한 행은 삭제할 수 있습니다.)`);
      return;
    }

    setSaving(true);
    setErrorMsg('');
    try {
      const payloadItems = rows.map(r => ({
        targetGroup: r.targetGroup.trim(),
        discountRate: r.discountRate.trim(),
        requiredDocs: r.requiredDocs.trim(),
        isInstantDiscount: Boolean(r.isInstantDiscount),
        details: r.details.trim(),
      }));

      if (payloadItems.length > 0 || saveMode === 'replace') {
        await bulkSaveCenterDiscounts(centerId, {
          items: payloadItems,
          replaceAll: saveMode === 'replace',
        });
      }
      if (note.trim() || saveMode === 'replace') {
        await saveCenterDiscountNote(centerId, note.trim());
      }

      onSaved(
        payloadItems.length > 0
          ? `AI 분석 결과 ${payloadItems.length}건의 할인 항목을 ${saveMode === 'replace' ? '교체 저장' : '추가 저장'}했습니다.`
          : 'AI 분석 추가 할인·혜택 안내 문구를 저장했습니다.',
      );
    } catch (err) {
      setErrorMsg(errorText(err, '할인 항목을 일괄 저장하지 못했습니다.'));
    } finally {
      setSaving(false);
    }
  }

  const busy = analyzing || saving;

  return (
    <div
      className="operator-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-discount-modal-title"
      onClick={() => !busy && onClose()}
    >
      <div className="operator-modal-card ai-import-modal-card" onClick={e => e.stopPropagation()}>
        <div className="operator-modal-head">
          <div>
            <h3 id="ai-discount-modal-title">AI URL로 할인표 불러오기</h3>
            <p className="ai-modal-subtitle">
              <strong>{centerName}</strong> · 홈페이지 감면 안내 URL에서 할인 표와 유의사항을 추출합니다. 저장 전 모든 칸을 직접 수정할 수 있습니다.
            </p>
          </div>
          <button type="button" className="operator-modal-close" aria-label="닫기" onClick={onClose} disabled={busy}>
            ×
          </button>
        </div>

        <form className="ai-url-form" onSubmit={handleAnalyze}>
          <label className="ai-url-label">
            할인·감면 안내 웹페이지 URL
            <div className="ai-url-input-row">
              <input
                type="url"
                placeholder="https://example.go.kr/facility/discount"
                value={url}
                onChange={e => setUrl(e.target.value)}
                disabled={busy}
                required
              />
              <button type="submit" className="portal-button portal-button-primary" disabled={busy}>
                {analyzing ? '분석 중...' : analyzed ? '다시 분석' : 'AI 분석 시작'}
              </button>
            </div>
            {defaultUrl && (
              <span className="ai-source-caption">
                등록된 센터 공식 홈페이지 URL이 기본값으로 채워졌습니다. 할인 안내 세부 페이지 주소로 수정해 분석할 수 있습니다.
              </span>
            )}
          </label>
        </form>

        {analyzing && (
          <div className="ai-loading-banner" role="status" aria-live="polite">
            <span className="ai-spinner" aria-hidden="true" />
            <span>웹페이지에서 할인·혜택 정보를 분석 중입니다...</span>
          </div>
        )}

        {errorMsg && (
          <div className="ai-alert-banner is-error" role="alert">
            <span>{errorMsg}</span>
            {!analyzing && url.trim() && (
              <button type="button" className="portal-button" onClick={handleAnalyze} disabled={busy}>
                다시 시도
              </button>
            )}
          </div>
        )}

        {warnings.length > 0 && (
          <div className="ai-alert-banner is-warning" role="status">
            <ul>
              {warnings.map((w, i) => <li key={i}>{w}</li>)}
            </ul>
          </div>
        )}

        {analyzed && !analyzing && (
          <div className="ai-preview-section">
            <div className="ai-preview-head">
              <div>
                <h4>추출 결과 미리보기 ({rows.length}건)</h4>
                {sourceUrl && <p className="ai-source-caption">출처: {sourceUrl}</p>}
              </div>
              <button type="button" className="portal-button" onClick={addBlankRow} disabled={busy}>
                + 행 추가
              </button>
            </div>

            <div className="portal-table-wrap ai-preview-table-wrap">
              <table className="portal-table ai-preview-table">
                <thead>
                  <tr>
                    <th>대상자 *</th>
                    <th>감면율 *</th>
                    <th>필요서류</th>
                    <th>즉시감면</th>
                    <th>세부내용</th>
                    <th>삭제</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, idx) => (
                    <tr key={row.key}>
                      <td>
                        <input
                          type="text"
                          aria-label={`${idx + 1}번 대상자`}
                          className={!row.targetGroup.trim() ? 'is-empty-required' : ''}
                          placeholder="대상자 입력"
                          value={row.targetGroup}
                          onChange={e => updateRow(row.key, 'targetGroup', e.target.value)}
                          disabled={saving}
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          aria-label={`${idx + 1}번 감면율`}
                          className={!row.discountRate.trim() ? 'is-empty-required' : ''}
                          placeholder="예: 50%"
                          value={row.discountRate}
                          onChange={e => updateRow(row.key, 'discountRate', e.target.value)}
                          disabled={saving}
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          aria-label={`${idx + 1}번 필요서류`}
                          placeholder="미기재 시 직접 입력"
                          value={row.requiredDocs}
                          onChange={e => updateRow(row.key, 'requiredDocs', e.target.value)}
                          disabled={saving}
                        />
                      </td>
                      <td>
                        <select
                          aria-label={`${idx + 1}번 즉시감면 가능`}
                          value={row.isInstantDiscount ? 'O' : '-'}
                          onChange={e => updateRow(row.key, 'isInstantDiscount', e.target.value === 'O')}
                          disabled={saving}
                        >
                          <option value="O">O (가능)</option>
                          <option value="-">- (현장 확인)</option>
                        </select>
                      </td>
                      <td>
                        <input
                          type="text"
                          aria-label={`${idx + 1}번 세부내용`}
                          placeholder="세부 조건"
                          value={row.details}
                          onChange={e => updateRow(row.key, 'details', e.target.value)}
                          disabled={saving}
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          className="portal-button operator-danger-button"
                          onClick={() => removeRow(row.key)}
                          disabled={saving}
                        >
                          삭제
                        </button>
                      </td>
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="ai-preview-empty">
                        추출된 할인 표 항목이 없습니다. 다른 URL로 다시 시도하거나 &lsquo;+ 행 추가&rsquo;로 직접 입력할 수 있습니다.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <label className="ai-note-field">
              추가 할인·혜택 안내 문구
              <textarea
                rows={3}
                maxLength={5000}
                placeholder="표 외에 중복 할인 제한이나 현장 증빙 안내 문구가 추출되면 여기에 표시됩니다."
                value={note}
                onChange={e => setNote(e.target.value)}
                disabled={saving}
              />
            </label>

            <fieldset className="ai-save-mode-group">
              <legend>저장 방식 선택</legend>
              <label className="ai-radio-option">
                <input
                  type="radio"
                  name="discount-save-mode"
                  value="append"
                  checked={saveMode === 'append'}
                  onChange={() => setSaveMode('append')}
                  disabled={saving}
                />
                <span>기존 목록에 추가 (현재 {existingCount}건 유지)</span>
              </label>
              <label className="ai-radio-option">
                <input
                  type="radio"
                  name="discount-save-mode"
                  value="replace"
                  checked={saveMode === 'replace'}
                  onChange={() => setSaveMode('replace')}
                  disabled={saving}
                />
                <span>기존 목록 교체 (현재 목록을 위 미리보기 내용으로 대체)</span>
              </label>
            </fieldset>
          </div>
        )}

        <div className="operator-modal-footer">
          <div className="operator-modal-footer-right">
            <button type="button" className="portal-button" onClick={onClose} disabled={busy}>
              취소
            </button>
            <button
              type="button"
              className="portal-button portal-button-primary"
              onClick={handleConfirmSave}
              disabled={busy || !analyzed || (rows.length === 0 && !note.trim())}
            >
              {saving ? '저장 중...' : '확정 및 일괄 저장'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
