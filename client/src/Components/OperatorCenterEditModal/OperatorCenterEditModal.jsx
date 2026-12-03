import { useState } from 'react';
import { errorText } from '../../Services/apiClient.js';
import { updateCenterInfo } from '../../Services/centerApplicationApi.js';
import { parseCenterInfoFromUrl } from '../../Services/centerScheduleDiscountApi.js';
import { composeOperatingHours, normalizeWebsiteUrl } from '../../Utils/centerApplications.js';
import { validateOperatingHours } from '../../Utils/operatingHours.js';
import './OperatorCenterEditModal.css';

export default function OperatorCenterEditModal({ center, onSaved, onClose }) {
  const [values, setValues] = useState(() => ({
    name: center.name || '',
    detailAddress: center.detailAddress || '',
    websiteUrl: center.websiteUrl || '',
    weekdayHours: center.weekdayHours || '',
    weekendHours: center.weekendHours || '',
    holidays: center.holidays || '',
    description: center.description || '',
    facilities: center.facilities || '',
  }));
  const [fieldErrors, setFieldErrors] = useState({});
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [aiNotice, setAiNotice] = useState('');
  const [aiError, setAiError] = useState('');

  async function handleAnalyzeUrl() {
    if (aiAnalyzing || saving) return;
    const urlCheck = normalizeWebsiteUrl(values.websiteUrl);
    if (!urlCheck.value) {
      setAiError(urlCheck.error || '분석할 센터 공식 홈페이지 URL을 입력해 주세요.');
      setAiNotice('');
      return;
    }
    setAiAnalyzing(true);
    setAiError('');
    setAiNotice('');
    try {
      const res = await parseCenterInfoFromUrl(urlCheck.value);
      setValues(prev => ({
        ...prev,
        websiteUrl: res?.sourceUrl || urlCheck.value,
        name: res?.name || prev.name,
        detailAddress: res?.detailAddress || prev.detailAddress,
        weekdayHours: res?.weekdayHours || prev.weekdayHours,
        weekendHours: res?.weekendHours || prev.weekendHours,
        holidays: res?.closedDays || prev.holidays,
        description: res?.description || prev.description,
        facilities: res?.facilities || prev.facilities,
      }));
      setAiNotice('AI가 홈페이지에서 추출한 정보를 채웠습니다. 변경 내용을 확인한 뒤 저장해 주세요.');
    } catch (err) {
      setAiError(errorText(err, 'AI 분석 중 일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.'));
    } finally {
      setAiAnalyzing(false);
    }
  }

  function handleChange(event) {
    const { name, value } = event.target;
    setValues(prev => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors(prev => ({ ...prev, [name]: '' }));
    }
    if (errorMsg) setErrorMsg('');
  }

  function validateForm() {
    const nextErrors = {};
    if (!values.name.trim()) nextErrors.name = '센터명을 입력해 주세요.';
    if (values.websiteUrl.trim()) {
      const urlCheck = normalizeWebsiteUrl(values.websiteUrl);
      if (urlCheck.error) nextErrors.websiteUrl = urlCheck.error;
    }
    if (values.weekdayHours.trim()) {
      const err = validateOperatingHours(values.weekdayHours, { allowClosed: true });
      if (err) nextErrors.weekdayHours = err;
    }
    if (values.weekendHours.trim()) {
      const err = validateOperatingHours(values.weekendHours, { allowClosed: true });
      if (err) nextErrors.weekendHours = err;
    }
    return nextErrors;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;
    const nextErrors = validateForm();
    setFieldErrors(nextErrors);
    setErrorMsg('');
    if (Object.keys(nextErrors).length > 0) return;

    const urlCheck = normalizeWebsiteUrl(values.websiteUrl);
    const payload = {
      name: values.name.trim(),
      detailAddress: values.detailAddress.trim(),
      websiteUrl: urlCheck.value || null,
      weekdayHours: values.weekdayHours.trim() || null,
      weekendHours: values.weekendHours.trim() || null,
      holidays: values.holidays.trim() || null,
      description: values.description.trim(),
      facilities: values.facilities.trim(),
    };
    const composed = composeOperatingHours(values.weekdayHours, values.weekendHours, center.operatingHours || '');
    if (composed) payload.operatingHours = composed;

    setSaving(true);
    try {
      const updated = await updateCenterInfo(center.id, payload);
      onSaved(updated);
    } catch (err) {
      // 409 중복 차단 등 오류 발생 시 입력값을 유지하고 폼 내부에 안내 메시지 표시
      const serverFieldErrors = err?.fieldErrors && typeof err.fieldErrors === 'object' ? err.fieldErrors : null;
      if (serverFieldErrors) setFieldErrors(prev => ({ ...prev, ...serverFieldErrors }));
      setErrorMsg(errorText(err, '센터 정보를 저장하지 못했습니다.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="operator-center-edit-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="operator-center-edit-title"
      onClick={() => !saving && onClose()}
    >
      <div className="operator-center-edit-card" onClick={e => e.stopPropagation()}>
        <div className="operator-center-edit-head">
          <div>
            <h3 id="operator-center-edit-title">센터 기본 정보 수정</h3>
            <p className="operator-center-edit-address">{center.address}</p>
          </div>
          <button
            type="button"
            className="operator-center-edit-close"
            aria-label="닫기"
            onClick={onClose}
            disabled={saving}
          >
            ×
          </button>
        </div>

        <form className="operator-center-edit-form" onSubmit={handleSubmit} noValidate>
          {errorMsg && (
            <p className="operator-center-edit-alert" role="alert">
              {errorMsg}
            </p>
          )}

          <div className="operator-center-edit-grid">
            <label>
              <span>센터명 *</span>
              <input
                type="text"
                name="name"
                value={values.name}
                onChange={handleChange}
                maxLength={150}
                disabled={saving}
                aria-invalid={Boolean(fieldErrors.name)}
                required
              />
              {fieldErrors.name && <small className="operator-center-edit-field-error">{fieldErrors.name}</small>}
            </label>

            <label>
              <span>상세 주소 (선택)</span>
              <input
                type="text"
                name="detailAddress"
                value={values.detailAddress}
                onChange={handleChange}
                placeholder="예: 2층 201호"
                maxLength={200}
                disabled={saving}
                aria-invalid={Boolean(fieldErrors.detailAddress)}
              />
              {fieldErrors.detailAddress && <small className="operator-center-edit-field-error">{fieldErrors.detailAddress}</small>}
            </label>

            <label className="operator-center-edit-wide">
              <span>홈페이지 URL (선택)</span>
              <div className="operator-center-edit-url-row">
                <input
                  type="url"
                  name="websiteUrl"
                  value={values.websiteUrl}
                  onChange={handleChange}
                  placeholder="https://..."
                  maxLength={500}
                  disabled={saving || aiAnalyzing}
                  aria-invalid={Boolean(fieldErrors.websiteUrl)}
                />
                <button
                  type="button"
                  className="portal-button portal-button-primary"
                  onClick={() => void handleAnalyzeUrl()}
                  disabled={saving || aiAnalyzing || !values.websiteUrl.trim()}
                >
                  {aiAnalyzing ? 'AI 분석 중...' : 'AI 분석 시작'}
                </button>
              </div>
              {fieldErrors.websiteUrl ? (
                <small className="operator-center-edit-field-error">{fieldErrors.websiteUrl}</small>
              ) : (
                <small className="operator-center-edit-help">
                  입력한 공식 홈페이지 주소는 센터 상세 화면과 AI 할인표 불러오기 기본 URL로 연동됩니다.
                </small>
              )}
              {aiNotice && <p className="operator-center-edit-ai-ok" role="status">{aiNotice}</p>}
              {aiError && (
                <div className="operator-center-edit-alert" role="alert">
                  <span>{aiError}</span>
                  <button type="button" className="portal-button" onClick={() => void handleAnalyzeUrl()} disabled={aiAnalyzing || saving}>
                    다시 시도
                  </button>
                </div>
              )}
            </label>

            <label>
              <span>평일 운영시간</span>
              <input
                type="text"
                name="weekdayHours"
                value={values.weekdayHours}
                onChange={handleChange}
                placeholder="예: 06:00 ~ 22:00"
                disabled={saving}
                aria-invalid={Boolean(fieldErrors.weekdayHours)}
              />
              {fieldErrors.weekdayHours && <small className="operator-center-edit-field-error">{fieldErrors.weekdayHours}</small>}
            </label>

            <label>
              <span>주말 운영시간</span>
              <input
                type="text"
                name="weekendHours"
                value={values.weekendHours}
                onChange={handleChange}
                placeholder="예: 09:00 ~ 18:00 또는 휴무"
                disabled={saving}
                aria-invalid={Boolean(fieldErrors.weekendHours)}
              />
              {fieldErrors.weekendHours && <small className="operator-center-edit-field-error">{fieldErrors.weekendHours}</small>}
            </label>

            <label className="operator-center-edit-wide">
              <span>휴무일 (선택)</span>
              <input
                type="text"
                name="holidays"
                value={values.holidays}
                onChange={handleChange}
                placeholder="예: 매월 둘째·넷째 일요일"
                maxLength={500}
                disabled={saving}
              />
            </label>

            <label className="operator-center-edit-wide">
              <span>센터 소개</span>
              <textarea
                name="description"
                rows={3}
                value={values.description}
                onChange={handleChange}
                disabled={saving}
              />
            </label>

            <label className="operator-center-edit-wide">
              <span>주요 시설 정보</span>
              <textarea
                name="facilities"
                rows={3}
                value={values.facilities}
                onChange={handleChange}
                disabled={saving}
              />
            </label>
          </div>

          <div className="operator-center-edit-actions">
            <button type="button" className="portal-button" onClick={onClose} disabled={saving}>
              취소
            </button>
            <button type="submit" className="portal-button portal-button-primary" disabled={saving}>
              {saving ? '저장 중...' : '변경사항 저장'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
