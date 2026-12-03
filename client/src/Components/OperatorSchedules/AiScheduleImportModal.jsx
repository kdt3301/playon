import { useEffect, useMemo, useRef, useState } from 'react';
import { errorText } from '../../Services/apiClient.js';
import {
  bulkSaveCenterSchedules,
  parseCenterSchedulesFromImage,
} from '../../Services/centerScheduleDiscountApi.js';
import { CENTER_SCHEDULE_TYPES, scheduleTypeMeta } from '../../Utils/centerSchedules.js';

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

let schSeq = 1;
function makeScheduleRow(raw = {}, fallbackDate = '') {
  schSeq += 1;
  const startDate = raw.start_date ?? raw.startDate ?? fallbackDate;
  const endDate = raw.end_date ?? raw.endDate ?? startDate;
  return {
    key: `ai-sch-${schSeq}`,
    scheduleType: raw.schedule_type ?? raw.scheduleType ?? 'EVENT',
    title: raw.title ?? '',
    startDate,
    endDate: endDate && startDate && endDate < startDate ? startDate : endDate,
    memo: raw.memo ?? '',
  };
}

export default function AiScheduleImportModal({
  centerId,
  centerName,
  defaultYear,
  defaultMonth,
  onSaved,
  onClose,
}) {
  const fileInputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [refYear, setRefYear] = useState(defaultYear);
  const [refMonth, setRefMonth] = useState(defaultMonth);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [analyzed, setAnalyzed] = useState(false);
  const [rows, setRows] = useState([]);
  const [replaceMonth, setReplaceMonth] = useState(false);
  const [warnings, setWarnings] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');

  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : ''), [file]);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  function selectFile(candidate) {
    if (!candidate) return;
    if (!ALLOWED_TYPES.includes(candidate.type)) {
      setErrorMsg('JPG, PNG, WEBP 형식의 이미지 파일만 업로드할 수 있습니다.');
      return;
    }
    if (candidate.size > MAX_FILE_BYTES) {
      setErrorMsg('이미지 파일 크기는 최대 10MB까지 업로드할 수 있습니다.');
      return;
    }
    setFile(candidate);
    setErrorMsg('');
    setWarnings([]);
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragActive(false);
    const dropped = event.dataTransfer?.files?.[0];
    if (dropped) selectFile(dropped);
  }

  async function handleAnalyze() {
    if (!file) {
      setErrorMsg('분석할 일정표 이미지 파일을 먼저 선택해 주세요.');
      return;
    }
    setAnalyzing(true);
    setErrorMsg('');
    setWarnings([]);
    try {
      const res = await parseCenterSchedulesFromImage(centerId, {
        file,
        year: refYear,
        month: refMonth,
      });
      const fallbackDate = `${refYear}-${String(refMonth).padStart(2, '0')}-01`;
      const nextRows = Array.isArray(res?.items)
        ? res.items.map(item => makeScheduleRow(item, fallbackDate))
        : [];
      setRows(nextRows);
      setWarnings(Array.isArray(res?.warnings) ? res.warnings : []);
      setAnalyzed(true);
    } catch (err) {
      setErrorMsg(errorText(err, '일정표 이미지를 분석하지 못했습니다. 잠시 후 다시 시도해 주세요.'));
    } finally {
      setAnalyzing(false);
    }
  }

  function updateRow(key, patch) {
    setRows(prev => prev.map(row => (row.key === key ? { ...row, ...patch } : row)));
  }

  function removeRow(key) {
    setRows(prev => prev.filter(row => row.key !== key));
  }

  function addBlankRow() {
    const fallbackDate = `${refYear}-${String(refMonth).padStart(2, '0')}-01`;
    setRows(prev => [...prev, makeScheduleRow({}, fallbackDate)]);
  }

  async function handleConfirmSave() {
    if (!centerId) return;
    if (rows.length === 0) {
      setErrorMsg('등록할 일정이 없습니다. 행을 추가하거나 이미지를 다시 분석해 주세요.');
      return;
    }
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      if (!row.title.trim()) {
        setErrorMsg(`${i + 1}번째 일정의 제목을 입력해 주세요.`);
        return;
      }
      if (!row.startDate || !row.endDate) {
        setErrorMsg(`${i + 1}번째 일정의 시작일과 종료일을 입력해 주세요.`);
        return;
      }
      if (row.startDate > row.endDate) {
        setErrorMsg(`${i + 1}번째 일정의 종료일은 시작일과 같거나 이후여야 합니다.`);
        return;
      }
    }

    setSaving(true);
    setErrorMsg('');
    try {
      const payload = {
        items: rows.map(row => ({
          title: row.title.trim(),
          scheduleType: row.scheduleType,
          startDate: row.startDate,
          endDate: row.endDate,
          memo: row.memo.trim(),
        })),
        ...(replaceMonth ? { replaceMonth: { year: refYear, month: refMonth } } : {}),
      };
      await bulkSaveCenterSchedules(centerId, payload);
      const targetMonthStr = rows[0]?.startDate?.slice(0, 7) || `${refYear}-${String(refMonth).padStart(2, '0')}`;
      onSaved({
        count: rows.length,
        targetMonth: targetMonthStr,
        replaced: replaceMonth,
      });
    } catch (err) {
      setErrorMsg(errorText(err, '일정을 달력에 일괄 등록하지 못했습니다.'));
    } finally {
      setSaving(false);
    }
  }

  const busy = analyzing || saving;
  const years = [];
  for (let y = defaultYear - 1; y <= defaultYear + 2; y += 1) years.push(y);

  return (
    <div
      className="operator-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-schedule-modal-title"
      onClick={() => !busy && onClose()}
    >
      <div className="operator-modal-card ai-import-modal-card" onClick={e => e.stopPropagation()}>
        <div className="operator-modal-head">
          <div>
            <h3 id="ai-schedule-modal-title">AI 일정표 이미지로 자동 등록</h3>
            <p className="ai-modal-subtitle">
              <strong>{centerName}</strong> · 월간 일정표·휴관 안내 이미지를 올리면 AI가 날짜와 일정을 추출합니다. 검토·수정 후 달력에 반영하세요.
            </p>
          </div>
          <button type="button" className="operator-modal-close" aria-label="닫기" onClick={onClose} disabled={busy}>
            ×
          </button>
        </div>

        <div className="ai-schedule-upload-grid">
          <div
            role="button"
            tabIndex={0}
            className={`ai-dropzone${dragActive ? ' is-drag-active' : ''}${file ? ' has-file' : ''}`}
            onClick={() => !busy && fileInputRef.current?.click()}
            onKeyDown={e => {
              if ((e.key === 'Enter' || e.key === ' ') && !busy) {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={e => { e.preventDefault(); if (!busy) setDragActive(true); }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            aria-label="일정표 이미지 파일 선택 또는 드래그 앤 드롭"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={e => selectFile(e.target.files?.[0])}
              disabled={busy}
            />
            {previewUrl ? (
              <div className="ai-dropzone-preview">
                <img src={previewUrl} alt="선택한 일정표 이미지 미리보기" />
                <div className="ai-dropzone-filemeta">
                  <strong>{file.name}</strong>
                  <span>{(file.size / 1024).toFixed(0)} KB · 클릭하거나 새 이미지를 놓아 교체</span>
                </div>
              </div>
            ) : (
              <div className="ai-dropzone-placeholder">
                <strong>일정표 이미지를 여기에 끌어다 놓거나 클릭해 선택하세요</strong>
                <span>JPG, PNG, WEBP 지원 · 최대 10MB</span>
              </div>
            )}
          </div>

          <div className="ai-schedule-ref-controls">
            <p className="ai-ref-caption">이미지에 연·월이 생략된 경우 아래 기준 연·월로 보정합니다.</p>
            <div className="ai-ref-selects">
              <label>
                기준 연도
                <select value={refYear} onChange={e => setRefYear(Number(e.target.value))} disabled={busy}>
                  {years.map(y => <option key={y} value={y}>{y}년</option>)}
                </select>
              </label>
              <label>
                기준 월
                <select value={refMonth} onChange={e => setRefMonth(Number(e.target.value))} disabled={busy}>
                  {Array.from({ length: 12 }, (_, idx) => idx + 1).map(m => (
                    <option key={m} value={m}>{m}월</option>
                  ))}
                </select>
              </label>
            </div>
            <button
              type="button"
              className="portal-button portal-button-primary ai-analyze-btn"
              onClick={handleAnalyze}
              disabled={busy || !file}
            >
              {analyzing ? 'AI 분석 중...' : analyzed ? '이미지 다시 분석' : 'AI 분석 시작'}
            </button>
          </div>
        </div>

        {analyzing && (
          <div className="ai-loading-banner" role="status" aria-live="polite">
            <span className="ai-spinner" aria-hidden="true" />
            <span>일정표 이미지에서 휴관일·접수·추첨 일정을 분석 중입니다...</span>
          </div>
        )}

        {errorMsg && (
          <div className="ai-alert-banner is-error" role="alert">
            <span>{errorMsg}</span>
            {!analyzing && file && (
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
              <h4>추출된 월간 일정 미리보기 ({rows.length}건)</h4>
              <button type="button" className="portal-button" onClick={addBlankRow} disabled={busy}>
                + 일정 행 추가
              </button>
            </div>

            <div className="portal-table-wrap ai-preview-table-wrap">
              <table className="portal-table ai-preview-table ai-schedule-preview-table">
                <thead>
                  <tr>
                    <th>유형</th>
                    <th>일정 제목 *</th>
                    <th>시작일 *</th>
                    <th>종료일 *</th>
                    <th>메모</th>
                    <th>삭제</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, idx) => {
                    const meta = scheduleTypeMeta(row.scheduleType);
                    return (
                      <tr key={row.key}>
                        <td>
                          <div className="ai-schedule-type-cell">
                            <span className={`center-schedule-badge ${meta.badgeClass}`}>{meta.label}</span>
                            <select
                              aria-label={`${idx + 1}번 일정 유형`}
                              value={row.scheduleType}
                              onChange={e => updateRow(row.key, { scheduleType: e.target.value })}
                              disabled={saving}
                            >
                              {CENTER_SCHEDULE_TYPES.map(t => (
                                <option key={t.value} value={t.value}>{t.label}</option>
                              ))}
                            </select>
                          </div>
                        </td>
                        <td>
                          <input
                            type="text"
                            aria-label={`${idx + 1}번 일정 제목`}
                            className={!row.title.trim() ? 'is-empty-required' : ''}
                            maxLength={150}
                            placeholder="예: 정기 휴관일"
                            value={row.title}
                            onChange={e => updateRow(row.key, { title: e.target.value })}
                            disabled={saving}
                          />
                        </td>
                        <td>
                          <input
                            type="date"
                            aria-label={`${idx + 1}번 시작일`}
                            value={row.startDate}
                            onChange={e => {
                              const nextStart = e.target.value;
                              updateRow(row.key, {
                                startDate: nextStart,
                                endDate: row.endDate && row.endDate < nextStart ? nextStart : row.endDate,
                              });
                            }}
                            disabled={saving}
                          />
                        </td>
                        <td>
                          <input
                            type="date"
                            aria-label={`${idx + 1}번 종료일`}
                            min={row.startDate}
                            value={row.endDate}
                            onChange={e => updateRow(row.key, { endDate: e.target.value })}
                            disabled={saving}
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            aria-label={`${idx + 1}번 메모`}
                            placeholder="부가 메모"
                            value={row.memo}
                            onChange={e => updateRow(row.key, { memo: e.target.value })}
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
                    );
                  })}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="ai-preview-empty">
                        추출된 일정이 없습니다. 다른 이미지로 다시 시도하거나 &lsquo;+ 일정 행 추가&rsquo;로 직접 입력할 수 있습니다.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <label className="ai-replace-month-check">
              <input
                type="checkbox"
                checked={replaceMonth}
                onChange={e => setReplaceMonth(e.target.checked)}
                disabled={saving}
              />
              <span>{refYear}년 {refMonth}월의 기존 등록 일정을 모두 교체하고 새로 등록 (해제 시 기존 일정에 추가)</span>
            </label>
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
              disabled={busy || !analyzed || rows.length === 0}
            >
              {saving ? '등록 중...' : '확정 및 달력에 일괄 등록'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
