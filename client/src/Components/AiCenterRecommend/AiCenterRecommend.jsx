import { useState } from 'react';
import { errorText } from '../../Services/apiClient.js';
import { recommendCentersByAi } from '../../Services/centerScheduleDiscountApi.js';
import { loginNavigation } from '../../Services/loginNavigation.js';
import { NEARBY_RADIUS_KM, RADIUS_OPTIONS } from '../../Hooks/useNearbyCenters.js';
import './AiCenterRecommend.css';

const EXAMPLE_PROMPTS = [
  '영등포구 근처에서 퇴근 후 수영이랑 헬스 같이 할 수 있고 다둥이 할인되는 곳 추천해줘',
  '강남·서초에서 주말 테니스나 배드민턴 대관 가능한 곳 알려줘',
  '안양에서 클라이밍이나 파크골프 배울 수 있는 공공 체육시설 추천해줘',
  '마포·용산에서 새벽 수영 강좌 있고 경로우대 할인되는 센터 찾아줘',
];

const TIME_PREF_LABELS = {
  EARLY_MORNING: '새벽·아침',
  DAYTIME: '오전·낮',
  EVENING: '퇴근 후·저녁',
  WEEKEND: '주말',
};

const INTENT_LABELS = {
  FACILITY: '시설 대관',
  PROGRAM: '강좌·레슨',
  PARKING: '주차 가능',
  INDOOR: '실내',
  OUTDOOR: '야외·공원',
};

export default function AiCenterRecommend({
  user,
  isAdmin = false,
  nearbyPosition = null,
  radiusKm,
  onRadiusChange,
  registered,
  onToggleRegister,
}) {
  const [query, setQuery] = useState('');
  const [localRadiusKm, setLocalRadiusKm] = useState(NEARBY_RADIUS_KM);
  const [guestPosition, setGuestPosition] = useState(null);
  const [useMyLocation, setUseMyLocation] = useState(false);
  const [locLoading, setLocLoading] = useState(false);
  const [locError, setLocError] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState(null);

  const activeRadiusKm = Number.isFinite(radiusKm) ? radiusKm : localRadiusKm;
  const effectivePosition = nearbyPosition || (useMyLocation ? guestPosition : null);

  function handleSelectRadius(next) {
    if (onRadiusChange) onRadiusChange(next);
    else setLocalRadiusKm(next);
  }

  function handleLocationToggle(checked) {
    setLocError('');
    if (!checked) {
      setUseMyLocation(false);
      return;
    }
    if (nearbyPosition) {
      setUseMyLocation(true);
      return;
    }
    if (!navigator.geolocation) {
      setLocError('이 브라우저에서는 위치 조회를 지원하지 않습니다. 지역명을 직접 입력해 주세요.');
      return;
    }
    setLocLoading(true);
    navigator.geolocation.getCurrentPosition(
      pos => {
        setGuestPosition({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
        setUseMyLocation(true);
        setLocLoading(false);
      },
      () => {
        setLocLoading(false);
        setUseMyLocation(false);
        setLocError('위치 권한을 확인하지 못했습니다. 지역명(예: 영등포구, 안양)을 질문에 함께 입력해 주세요.');
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  }

  async function runRecommend(targetQuery) {
    const trimmed = String(targetQuery ?? query).trim();
    if (trimmed.length < 2) {
      setErrorMsg('원하는 지역, 운동 종목, 시간대나 할인 조건을 2자 이상 입력해 주세요.');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await recommendCentersByAi({
        query: trimmed,
        latitude: effectivePosition?.latitude,
        longitude: effectivePosition?.longitude,
        radiusKm: activeRadiusKm,
      });
      setResult(data);
    } catch (err) {
      setErrorMsg(errorText(err, 'AI 추천 결과를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'));
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    void runRecommend(query);
  }

  function handleExampleClick(promptText) {
    setQuery(promptText);
    void runRecommend(promptText);
  }

  const parsedChips = result?.parsedFilters
    ? [
      ...(result.parsedFilters.regions || []).map(r => `지역: ${r}`),
      ...(result.parsedFilters.sports || []).map(s => `종목: ${s}`),
      ...(result.parsedFilters.timePrefs || []).map(t => `시간: ${TIME_PREF_LABELS[t] || t}`),
      ...(result.parsedFilters.discounts || []).map(d => `할인: ${d}`),
      ...(result.parsedFilters.wantsInstantDiscount ? ['즉시감면'] : []),
      ...(result.parsedFilters.intents || []).map(i => INTENT_LABELS[i] || i),
      ...(result.parsedFilters.radiusKm ? [`반경 ${result.parsedFilters.radiusKm}km`] : []),
    ]
    : [];

  return (
    <section className="ai-recommend-panel" aria-label="AI 맞춤 체육센터 추천">
      <div className="ai-recommend-head">
        <div>
          <span className="ai-recommend-eyebrow">AI 맞춤 추천</span>
          <h2>원하는 조건으로 체육센터를 물어보세요</h2>
          <p>
            지역, 운동 종목, 퇴근 후·주말 시간대, 다둥이·경로우대 같은 감면 조건까지 자연어로 입력하면 실제 등록된 센터 중에서 최적의 곳을 추천해 드립니다.
          </p>
        </div>
        {result && (
          <button
            type="button"
            className="portal-button"
            onClick={() => { setResult(null); setErrorMsg(''); }}
            disabled={loading}
          >
            추천 결과 닫기
          </button>
        )}
      </div>

      <form className="ai-recommend-form" onSubmit={handleSubmit}>
        <div className="ai-recommend-input-row">
          <input
            type="text"
            aria-label="AI 체육센터 추천 질문"
            maxLength={300}
            placeholder="예: 영등포구 근처에서 퇴근 후 수영이랑 헬스 같이 할 수 있고 다둥이 할인되는 곳 추천해줘"
            value={query}
            onChange={e => setQuery(e.target.value)}
            disabled={loading}
          />
          <button
            type="submit"
            className="portal-button portal-button-primary ai-recommend-submit"
            disabled={loading}
          >
            {loading ? 'AI 분석 중...' : 'AI 추천 받기'}
          </button>
        </div>

        <div className="ai-recommend-subbar">
          <label className="ai-recommend-loc-check">
            <input
              type="checkbox"
              checked={Boolean(effectivePosition)}
              onChange={e => handleLocationToggle(e.target.checked)}
              disabled={loading || locLoading || Boolean(nearbyPosition)}
            />
            <span>
              {nearbyPosition
                ? `현재 위치 기준 반경 ${activeRadiusKm}km 자동 반영 중 (주변 위치 찾기 ON)`
                : locLoading
                  ? '현재 위치를 확인하고 있습니다...'
                  : `내 현재 위치(반경 ${activeRadiusKm}km) 함께 반영`}
            </span>
          </label>
          <div className="ai-recommend-radius-group" role="group" aria-label="AI 추천 검색 반경 선택">
            {RADIUS_OPTIONS.map(option => (
              <button
                key={option}
                type="button"
                className={`ai-recommend-radius-btn${activeRadiusKm === option ? ' is-active' : ''}`}
                aria-pressed={activeRadiusKm === option}
                disabled={loading}
                onClick={() => handleSelectRadius(option)}
              >
                {option}km
              </button>
            ))}
          </div>
          {locError && <span className="ai-recommend-loc-error" role="alert">{locError}</span>}
        </div>
      </form>

      <div className="ai-recommend-examples" aria-label="추천 질문 예시">
        <span className="ai-recommend-examples-label">예시 질문:</span>
        {EXAMPLE_PROMPTS.map(sample => (
          <button
            key={sample}
            type="button"
            className="ai-recommend-chip"
            onClick={() => handleExampleClick(sample)}
            disabled={loading}
          >
            {sample}
          </button>
        ))}
      </div>

      {loading && (
        <div className="ai-recommend-loading" role="status" aria-live="polite">
          <span className="ai-recommend-spinner" aria-hidden="true" />
          <span>실제 등록된 스포츠센터와 강좌·할인 정보를 바탕으로 맞춤 추천을 생성 중입니다...</span>
        </div>
      )}

      {errorMsg && (
        <div className="ai-recommend-error" role="alert">
          <span>{errorMsg}</span>
          <button type="button" className="portal-button" onClick={() => void runRecommend(query)} disabled={loading}>
            다시 시도
          </button>
        </div>
      )}

      {result && !loading && (
        <div className="ai-recommend-results">
          <div className="ai-recommend-summary-box">
            <div className="ai-recommend-summary-top">
              <strong>{result.isFallback ? '조건 일치도 기반 추천 요약' : 'AI 추천 요약'}</strong>
              <span className="ai-recommend-meta-count">
                후보 {result.candidateCount}곳 검토 · {result.recommendations.length}곳 추천
                {result.isFallback ? ' (안전 폴백)' : ''}
              </span>
            </div>
            <p>{result.summary}</p>
            {parsedChips.length > 0 && (
              <ul className="ai-recommend-parsed-chips" aria-label="인식된 조건">
                {parsedChips.map(chip => <li key={chip}>{chip}</li>)}
              </ul>
            )}
          </div>

          {result.recommendations.length > 0 ? (
            <div className="ai-recommend-grid">
              {result.recommendations.map(rec => {
                const isRegistered = registered?.isRegistered?.(rec.centerId);
                const isBusy = registered?.busyId === rec.centerId;
                return (
                  <article className={`ai-recommend-card${isRegistered ? ' is-registered' : ''}`} key={rec.centerId}>
                    <div className="ai-recommend-card-top">
                      <span className="ai-recommend-rank">추천 {rec.rank}위</span>
                      {Number.isFinite(rec.distanceKm) && (
                        <span className="ai-recommend-distance">{rec.distanceKm.toFixed(2)} km</span>
                      )}
                    </div>

                    <h3>{rec.name}</h3>
                    <p className="ai-recommend-address">{rec.address || rec.region}</p>
                    {rec.operatingHours && (
                      <p className="ai-recommend-hours">운영시간: {rec.operatingHours}</p>
                    )}

                    <div className="ai-recommend-reason-box">
                      <strong>추천 이유</strong>
                      <p>{rec.reason}</p>
                      {rec.matchedTags?.length > 0 && (
                        <ul className="ai-recommend-tags" aria-label="핵심 매칭 포인트">
                          {rec.matchedTags.map(tag => <li key={tag}>#{tag}</li>)}
                        </ul>
                      )}
                    </div>

                    {rec.sports?.length > 0 && (
                      <ul className="ai-recommend-sports" aria-label="운영 종목">
                        {rec.sports.map(sp => <li key={sp}>{sp}</li>)}
                      </ul>
                    )}

                    {rec.discounts?.length > 0 && (
                      <p className="ai-recommend-discounts">
                        <strong>감면 혜택:</strong>{' '}
                        {rec.discounts.slice(0, 3).map(d => `${d.targetGroup} ${d.discountRate}`).join(' · ')}
                        {rec.discounts.length > 3 ? ` 외 ${rec.discounts.length - 3}종` : ''}
                      </p>
                    )}

                    {(rec.programs?.length > 0 || rec.facilities?.length > 0) && (
                      <div className="ai-recommend-highlights">
                        {rec.programs?.length > 0 && (
                          <p>
                            <strong>주요 강좌:</strong>{' '}
                            {rec.programs.slice(0, 2).map(p => `${p.name}(${p.startTime})`).join(', ')}
                          </p>
                        )}
                        {rec.facilities?.length > 0 && (
                          <p>
                            <strong>대관 시설:</strong>{' '}
                            {rec.facilities.slice(0, 2).map(f => f.name).join(', ')}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="ai-recommend-card-actions">
                      <a
                        className="portal-button"
                        href={`#/centers/${encodeURIComponent(rec.centerId)}`}
                      >
                        상세 보기
                      </a>
                      {!isAdmin && (!user ? (
                        <a
                          className="portal-button portal-button-primary"
                          href="#/login"
                          onClick={() => loginNavigation.remember('#/centers')}
                        >
                          센터 등록하기
                        </a>
                      ) : (
                        <button
                          type="button"
                          className={`portal-button${isRegistered ? '' : ' portal-button-primary'}`}
                          disabled={isBusy}
                          onClick={() => onToggleRegister?.({ id: rec.centerId, name: rec.name })}
                        >
                          {isBusy ? '처리 중...' : isRegistered ? '등록됨 / 해제' : '센터 등록하기'}
                        </button>
                      ))}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="ai-recommend-empty">조건에 맞는 센터를 찾지 못했습니다. 지역이나 종목을 조금 넓혀 다시 질문해 보세요.</p>
          )}
        </div>
      )}
    </section>
  );
}
