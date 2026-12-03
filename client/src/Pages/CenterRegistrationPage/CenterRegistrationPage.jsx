import { roleOf } from '../../Utils/roles.js';
import PortalLayout from '../../Components/PortalLayout.jsx';
import BackButton from '../../Components/BackButton.jsx';
import MemberAccess from '../../Components/MemberAccess.jsx';
import MyCenterApplications from '../../Components/CenterApplications/MyCenterApplications.jsx';
import CenterLocationPicker from '../../Components/CenterLocationPicker/CenterLocationPicker.jsx';
import useSession from '../../Hooks/useSession.js';
import useCenterRegistration from '../../Hooks/useCenterRegistration.js';
import { sportsOptions } from '../../Utils/centerApplications.js';
import Toast from '../../Components/Toast/Toast.jsx';
import { operatingHoursHelp } from '../../Utils/operatingHours.js';
import { MOCK_MODE } from '../../Services/apiClient.js';
import './CenterRegistrationPage.css';

const topFields = [
  ['name', '스포츠센터 이름'],
  ['representative', '대표자 / 운영 담당자 이름'],
  ['contact', '연락처'],
];

const bottomFields = [
  ['detailAddress', '상세 주소 (선택)'],
  ['weekdayHours', '평일 운영시간'],
  ['weekendHours', '주말 운영시간'],
  ['holidays', '휴무일 (선택)'],
];

const OPTIONAL_FIELDS = new Set(['detailAddress', 'websiteUrl', 'holidays']);
const BLUR_CHECK_FIELDS = new Set(['contact', 'websiteUrl', 'weekdayHours', 'weekendHours']);
const HOURS_FIELDS = new Set(['weekdayHours', 'weekendHours']);

export default function CenterRegistrationPage() {
  const { user, isGuest } = useSession();
  return (
    <PortalLayout active="centers">
      <main className="portal-content center-registration">
        <BackButton
          fallbackHref={roleOf(user) === 'CENTER_OPERATOR' ? '#/operator' : '#/centers'}
          fallbackLabel={roleOf(user) === 'CENTER_OPERATOR' ? '내 센터 관리' : '센터 찾기/등록'}
        />
        <div className="portal-page-heading"><h1>내 센터 등록 신청</h1></div>
        <MemberAccess allowOperator>
          <RegistrationForm />
          {!isGuest && <MyCenterApplications />}
        </MemberAccess>
      </main>
    </PortalLayout>
  );
}

function renderField(form, [name, label]) {
  const optional = OPTIONAL_FIELDS.has(name);
  return (
    <div key={name}>
      <label htmlFor={`center-${name}`}>{label}{!optional && ' *'}</label>
      <input
        id={`center-${name}`}
        name={name}
        type={name === 'contact' ? 'tel' : name === 'websiteUrl' ? 'url' : 'text'}
        value={form.values[name]}
        onChange={form.change}
        onBlur={BLUR_CHECK_FIELDS.has(name) ? form.checkField : undefined}
        required={!optional}
        aria-invalid={Boolean(form.errors[name])}
        aria-describedby={form.errors[name] ? `center-${name}-error` : undefined}
        placeholder={
          name === 'weekdayHours'
            ? '예: 09:00 ~ 21:00'
            : name === 'weekendHours'
              ? '예: 10:00 ~ 18:00 또는 휴무'
              : name === 'holidays'
                ? '예: 매월 둘째·넷째 일요일'
                : name === 'contact'
                  ? '예: 010-0000-0000'
                  : name === 'detailAddress'
                    ? '예: 2층 201호'
                    : name === 'websiteUrl'
                      ? 'https://...'
                      : undefined
        }
      />
      {form.errors[name] && (
        <p className="center-registration-error" id={`center-${name}-error`} role="alert">
          {form.errors[name]}
        </p>
      )}
      {name === 'websiteUrl' && (
        <p className="center-registration-help">
          공식 홈페이지 주소를 입력하면 센터 상세 화면과 AI 할인표 불러오기에 바로 활용됩니다.
        </p>
      )}
      {HOURS_FIELDS.has(name) && (
        <p className="center-registration-help">
          {operatingHoursHelp} · 쉬는 날은 휴무로 입력할 수 있습니다.
        </p>
      )}
    </div>
  );
}

function RegistrationForm() {
  // 서버 모드: 서버 로그인 회원이면 신청 가능 (5-4)
  const { isMock: mockSession, source, isGuest, logout } = useSession();
  const isMock = MOCK_MODE ? mockSession : source === 'server';
  const form = useCenterRegistration();

  async function switchToNormalLogin() {
    form.closeGuestPreview();
    await logout();
    window.location.hash = '/login';
    window.scrollTo(0, 0);
  }

  return (
    <form className="portal-panel" onSubmit={form.submit} noValidate aria-busy={form.pending}>
      <Toast notification={form.toast.notification} onClose={form.toast.close} />
      {isGuest && (
        <div className="center-guest-banner" role="status">
          <strong>게스트 체험 모드</strong>
          <span>게스트 체험 모드입니다. 입력 및 AI 자동 채우기를 체험할 수 있으며, 실제 DB에는 저장되지 않습니다.</span>
        </div>
      )}
      <section className="center-url-ai-box" aria-label="홈페이지 URL 기반 AI 자동 입력">
        <label htmlFor="center-websiteUrl">홈페이지 URL (선택)</label>
        <div className="center-url-ai-row">
          <input
            id="center-websiteUrl"
            name="websiteUrl"
            type="url"
            value={form.values.websiteUrl}
            onChange={form.change}
            onBlur={form.checkField}
            disabled={!isMock || form.pending || form.aiAnalyzing}
            aria-invalid={Boolean(form.errors.websiteUrl)}
            aria-describedby={form.errors.websiteUrl ? 'center-websiteUrl-error' : undefined}
            placeholder="https://..."
          />
          {!MOCK_MODE && (
            <button
              type="button"
              className="portal-button portal-button-primary center-url-ai-btn"
              onClick={() => void form.analyzeWebsiteUrl()}
              disabled={!isMock || form.pending || form.aiAnalyzing || !form.values.websiteUrl.trim()}
            >
              {form.aiAnalyzing ? (
                <>
                  <span className="center-url-ai-spinner" aria-hidden="true" />
                  <span>AI 분석 중...</span>
                </>
              ) : (
                'AI 분석 시작'
              )}
            </button>
          )}
        </div>
        {form.errors.websiteUrl && (
          <p className="center-registration-error" id="center-websiteUrl-error" role="alert">
            {form.errors.websiteUrl}
          </p>
        )}
        <p className="center-registration-help">
          센터 공식 홈페이지 주소를 입력하고 <strong>AI 분석 시작</strong>을 누르면 센터명·전화번호·운영시간·휴무일·종목과 지도 검색어를 자동으로 채워 드립니다.
        </p>
        {form.aiNotice && (
          <p className="center-url-ai-banner is-success" role="status">
            {form.aiNotice}
          </p>
        )}
        {form.aiWarnings.length > 0 && (
          <div className="center-url-ai-banner is-warning" role="status">
            {form.aiWarnings.map((warn, idx) => <p key={idx}>{warn}</p>)}
          </div>
        )}
        {form.aiError && (
          <div className="center-url-ai-banner is-error" role="alert">
            <span>{form.aiError}</span>
            <button
              type="button"
              className="portal-button"
              onClick={() => void form.analyzeWebsiteUrl()}
              disabled={form.aiAnalyzing || form.pending}
            >
              다시 시도
            </button>
          </div>
        )}
      </section>
      <p className="center-registration-notice">
        {!isMock
          ? '현재는 신청서를 저장할 수 없습니다.'
          : MOCK_MODE
            ? '신청서를 이 기기에 저장합니다. 실제 지도 위치 선택 후 심사 과정을 거쳐 공개됩니다.'
            : '신청서를 서버에 저장합니다. 실제 지도 위치 검색으로 주소를 선택한 뒤 관리자 승인을 받으면 공개되며, 센터 상세 화면에는 선택하신 위치의 카카오맵 지도가 표시됩니다.'}
      </p>
      <fieldset disabled={!isMock || form.pending} className="center-registration-fields">
        <legend>내 센터 기본 정보</legend>
        {topFields.map(field => renderField(form, field))}
        <div className="center-registration-wide">
          <CenterLocationPicker
            address={form.values.address}
            coordinates={form.coordinates}
            query={form.locationQuery}
            onQueryChange={form.updateLocationQuery}
            searching={form.searching}
            searchResults={form.searchResults}
            searchError={form.searchError}
            onSearch={() => void form.searchLocation()}
            onSelect={form.selectLocation}
            onClear={form.clearLocation}
            error={form.errors.address}
            geoMessage={form.geoMessage}
            disabled={!isMock || form.pending}
          />
        </div>
        {bottomFields.map(field => renderField(form, field))}
        <div className="center-registration-wide">
          <fieldset className="center-registration-sports">
            <legend>운영 종목 *</legend>
            {sportsOptions.map(sport => (
              <label key={sport}>
                <input
                  type="checkbox"
                  name="sports"
                  aria-invalid={Boolean(form.errors.sports)}
                  aria-describedby={form.errors.sports ? 'center-sports-error' : undefined}
                  value={sport}
                  checked={form.values.sports.includes(sport)}
                  onChange={form.change}
                />
                {sport}
              </label>
            ))}
          </fieldset>
          {form.errors.sports && (
            <p id="center-sports-error" className="center-registration-error" role="alert">
              {form.errors.sports}
            </p>
          )}
        </div>
        {[['description', '센터 소개'], ['facilities', '주요 시설 정보']].map(([name, label]) => (
          <div className="center-registration-wide" key={name}>
            <label htmlFor={`center-${name}`}>{label} *</label>
            <textarea
              id={`center-${name}`}
              name={name}
              rows={4}
              value={form.values[name]}
              onChange={form.change}
              required
              aria-invalid={Boolean(form.errors[name])}
              aria-describedby={form.errors[name] ? `center-${name}-error` : undefined}
            />
            {form.errors[name] && (
              <p className="center-registration-error" id={`center-${name}-error`} role="alert">
                {form.errors[name]}
              </p>
            )}
          </div>
        ))}
      </fieldset>
      <div className="center-registration-submit-row">
        <button
          className="portal-button portal-button-primary"
          type="submit"
          disabled={!isMock || form.pending || form.searching || !form.hasVerifiedLocation}
        >
          {form.pending ? '처리 중' : '내 센터 등록 신청'}
        </button>
        {!form.hasVerifiedLocation && (
          <span className="center-registration-help">지도 검색으로 실제 위치를 선택하면 내 센터 등록 신청 버튼이 활성화됩니다.</span>
        )}
      </div>
      {form.message && (
        <p
          className={`center-registration-result${form.messageTone === 'error' ? ' is-error' : ''}`}
          role={form.messageTone === 'error' ? 'alert' : 'status'}
        >
          {form.message}
        </p>
      )}
      {form.guestPreviewOpen && (
        <div
          className="center-guest-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="center-guest-preview-title"
          onClick={form.closeGuestPreview}
        >
          <div className="center-guest-modal-card" onClick={e => e.stopPropagation()}>
            <span className="center-guest-modal-badge">체험 완료</span>
            <h2 id="center-guest-preview-title">센터 등록 폼 체험이 완료되었습니다</h2>
            <p>
              게스트 체험 모드라 실제 DB 저장은 건너뛰었습니다. 입력하신 정보는 센터 목록이나 지도에 반영되지 않으며, 일반 회원으로 로그인하시면 실제 센터 등록을 신청할 수 있습니다.
            </p>
            <div className="center-guest-modal-actions">
              <button type="button" className="portal-button" onClick={form.closeGuestPreview}>
                계속 체험하기
              </button>
              <button type="button" className="portal-button portal-button-primary" onClick={() => void switchToNormalLogin()}>
                일반 로그인으로 이동
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
