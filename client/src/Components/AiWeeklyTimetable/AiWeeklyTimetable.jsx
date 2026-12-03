import { useMemo, useState } from 'react';
import { errorText } from '../../Services/apiClient.js';
import { generateAiWeeklyTimetable } from '../../Services/centerScheduleDiscountApi.js';
import './AiWeeklyTimetable.css';

const WEEK_DAYS = [
  { code: 'MON', label: '월' },
  { code: 'TUE', label: '화' },
  { code: 'WED', label: '수' },
  { code: 'THU', label: '목' },
  { code: 'FRI', label: '금' },
  { code: 'SAT', label: '토' },
  { code: 'SUN', label: '일' },
];

const TIME_SLOT_OPTIONS = [
  { value: 'EVENING', label: '퇴근 후·저녁 (18:00~22:00)' },
  { value: 'MORNING', label: '새벽·오전 (06:00~12:00)' },
  { value: 'AFTERNOON', label: '오후 (12:00~18:00)' },
  { value: 'ANY', label: '시간대 무관' },
];

const SAMPLE_PROMPTS = [
  '평일 퇴근 후 주 3회로 수영 2번, 헬스나 배드민턴 1번 섞어서 짜줘',
  '아침·오전 시간대에 유산소랑 요가·필라테스 위주로 주 4회 구성해줘',
  '주말 포함해서 시설 대관과 강좌를 골고루 섞어 주 3회 시간표 만들어줘',
];

function formatWon(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return '';
  return `${num.toLocaleString('ko-KR')}원`;
}

export default function AiWeeklyTimetable({ centers = [] }) {
  const [expanded, setExpanded] = useState(true);
  const [selectedCenterIds, setSelectedCenterIds] = useState(() => centers.map(c => c.id));
  const [preferredDays, setPreferredDays] = useState(['MON', 'TUE', 'WED', 'THU', 'FRI']);
  const [preferredTimeSlot, setPreferredTimeSlot] = useState('EVENING');
  const [weeklyFrequency, setWeeklyFrequency] = useState(3);
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState(null);

  const validCenterIds = useMemo(() => {
    const allowed = new Set(centers.map(c => c.id));
    const filtered = selectedCenterIds.filter(id => allowed.has(id));
    return filtered.length ? filtered : centers.map(c => c.id);
  }, [centers, selectedCenterIds]);

  function toggleCenter(id) {
    setSelectedCenterIds(prev => {
      const current = prev.filter(item => centers.some(c => c.id === item));
      const base = current.length ? current : centers.map(c => c.id);
      if (base.includes(id)) {
        if (base.length === 1) return base; // 최소 1개 센터 유지
        return base.filter(item => item !== id);
      }
      return [...base, id];
    });
  }

  function toggleDay(code) {
    setPreferredDays(prev => {
      if (prev.includes(code)) {
        if (prev.length === 1) return prev; // 최소 1개 요일 유지
        return prev.filter(item => item !== code);
      }
      return [...prev, code];
    });
  }

  async function runGenerate(overridePrompt) {
    const finalPrompt = typeof overridePrompt === 'string' ? overridePrompt : prompt;
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await generateAiWeeklyTimetable({
        prompt: finalPrompt.trim(),
        preferredDays,
        preferredTimeSlot,
        weeklyFrequency,
        centerIds: validCenterIds,
      });
      setResult(data);
    } catch (err) {
      setErrorMsg(errorText(err, 'AI 주간 운동 시간표를 생성하지 못했습니다. 잠시 후 다시 시도해 주세요.'));
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    void runGenerate();
  }

  const dayColumns = useMemo(() => {
    if (!result) return [];
    return WEEK_DAYS.map(day => {
      const existing = (result.existingSchedules || []).filter(s => s.day === day.code);
      const recommended = (result.timetable || []).filter(s => s.day === day.code);
      const merged = [
        ...existing.map((item, idx) => ({ ...item, _category: 'existing', _key: `ex-${day.code}-${item.id}-${idx}` })),
        ...recommended.map((item, idx) => ({ ...item, _category: 'recommended', _key: `rec-${day.code}-${item.courseId || item.facilityId}-${idx}` })),
      ].sort((a, b) => a.startTime.localeCompare(b.startTime));
      return { ...day, items: merged };
    });
  }, [result]);

  return (
    <section className="portal-panel ai-timetable-panel" aria-label="AI 맞춤 주간 운동 시간표">
      <div className="ai-timetable-head">
        <div>
          <span className="ai-timetable-badge">AI 주간 운동 플래너</span>
          <h2>내 등록 센터 기반 AI 맞춤 주간 운동 시간표</h2>
          <p>
            현재 수강 중인 강좌·예약된 시설 대관과 시간이 겹치지 않도록, 내가 등록한 센터의 실제 강좌·시설만으로 주간 운동 루틴을 짜드립니다.
          </p>
        </div>
        <button
          type="button"
          className="portal-button"
          onClick={() => setExpanded(prev => !prev)}
          aria-expanded={expanded}
        >
          {expanded ? '접기' : 'AI 시간표 열기'}
        </button>
      </div>

      {expanded && (
        <>
          <form className="ai-timetable-form" onSubmit={handleSubmit}>
            <div className="ai-timetable-field">
              <span className="ai-timetable-label">포함할 내 등록 센터 ({validCenterIds.length}곳 선택)</span>
              <div className="ai-timetable-chips">
                {centers.map(center => {
                  const active = validCenterIds.includes(center.id);
                  return (
                    <button
                      key={center.id}
                      type="button"
                      className={`ai-tt-chip${active ? ' is-selected' : ''}`}
                      aria-pressed={active}
                      onClick={() => toggleCenter(center.id)}
                      disabled={loading}
                    >
                      {center.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="ai-timetable-options-grid">
              <div className="ai-timetable-field">
                <span className="ai-timetable-label">선호 요일</span>
                <div className="ai-timetable-day-pills">
                  {WEEK_DAYS.map(day => {
                    const active = preferredDays.includes(day.code);
                    return (
                      <button
                        key={day.code}
                        type="button"
                        className={`ai-tt-day-btn${active ? ' is-selected' : ''}`}
                        aria-pressed={active}
                        onClick={() => toggleDay(day.code)}
                        disabled={loading}
                      >
                        {day.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="ai-timetable-field">
                <span className="ai-timetable-label">선호 시간대</span>
                <select
                  value={preferredTimeSlot}
                  onChange={e => setPreferredTimeSlot(e.target.value)}
                  disabled={loading}
                >
                  {TIME_SLOT_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </label>

              <label className="ai-timetable-field">
                <span className="ai-timetable-label">주간 목표 횟수</span>
                <select
                  value={weeklyFrequency}
                  onChange={e => setWeeklyFrequency(Number(e.target.value))}
                  disabled={loading}
                >
                  {[1, 2, 3, 4, 5, 6, 7].map(n => (
                    <option key={n} value={n}>주 {n}회</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="ai-timetable-field">
              <label htmlFor="ai-timetable-prompt" className="ai-timetable-label">
                원하는 운동 조합·요청 (선택)
              </label>
              <div className="ai-timetable-input-row">
                <input
                  id="ai-timetable-prompt"
                  type="text"
                  maxLength={400}
                  placeholder="예: 평일 퇴근 후 주 3회로 수영 2번, 헬스나 배드민턴 1번 섞어서 짜줘"
                  value={prompt}
                  onChange={e => setPrompt(e.target.value)}
                  disabled={loading}
                />
                <button
                  type="submit"
                  className="portal-button portal-button-primary ai-timetable-submit"
                  disabled={loading || validCenterIds.length === 0}
                >
                  {loading ? '시간표 생성 중...' : 'AI 주간 시간표 만들기'}
                </button>
              </div>
            </div>

            <div className="ai-timetable-samples" aria-label="요청 예시">
              <span>예시:</span>
              {SAMPLE_PROMPTS.map(sample => (
                <button
                  key={sample}
                  type="button"
                  className="ai-tt-sample-btn"
                  disabled={loading}
                  onClick={() => {
                    setPrompt(sample);
                    void runGenerate(sample);
                  }}
                >
                  {sample}
                </button>
              ))}
            </div>
          </form>

          {loading && (
            <div className="ai-timetable-loading" role="status" aria-live="polite">
              <span className="ai-timetable-spinner" aria-hidden="true" />
              <span>내 기존 수강·예약 일정과 등록 센터의 강좌·시설을 대조해 충돌 없는 주간 시간표를 만들고 있습니다...</span>
            </div>
          )}

          {errorMsg && (
            <div className="ai-timetable-alert is-error" role="alert">
              <span>{errorMsg}</span>
              <button type="button" className="portal-button" onClick={() => void runGenerate()} disabled={loading}>
                다시 시도
              </button>
            </div>
          )}

          {result && !loading && (
            <div className="ai-timetable-result">
              <div className="ai-timetable-summary">
                <div className="ai-timetable-summary-top">
                  <strong>AI 주간 루틴 요약</strong>
                  <span>
                    추천 {result.timetable.length}건 · 기존 내 일정 {result.existingSchedules.length}건 반영 (시간 충돌 검증 완료)
                  </span>
                </div>
                <p>{result.summary}</p>
              </div>

              {result.warnings?.length > 0 && (
                <div className="ai-timetable-alert is-warning" role="status">
                  <ul>
                    {result.warnings.map((w, idx) => <li key={idx}>{w}</li>)}
                  </ul>
                </div>
              )}

              <div className="ai-timetable-grid" aria-label="주간 운동 시간표">
                {dayColumns.map(col => (
                  <div key={col.code} className="ai-timetable-day-col">
                    <div className={`ai-timetable-day-head${preferredDays.includes(col.code) ? ' is-preferred' : ''}`}>
                      <strong>{col.label}요일</strong>
                      <span>{col.items.length}건</span>
                    </div>
                    <div className="ai-timetable-day-body">
                      {col.items.length === 0 ? (
                        <p className="ai-timetable-rest">휴식 / 일정 없음</p>
                      ) : (
                        col.items.map(item => (
                          item._category === 'existing' ? (
                            <article key={item._key} className="ai-tt-card is-existing">
                              <div className="ai-tt-card-top">
                                <span className="ai-tt-kind-badge is-existing">
                                  {item.source === 'ENROLLED' ? '기존 수강' : '기존 대관'}
                                </span>
                                <span className="ai-tt-time">{item.startTime}~{item.endTime}</span>
                              </div>
                              <h4>{item.title}</h4>
                              <p className="ai-tt-center">{item.centerName}</p>
                            </article>
                          ) : (
                            <article key={item._key} className={`ai-tt-card is-${item.kind.toLowerCase()}`}>
                              <div className="ai-tt-card-top">
                                <span className={`ai-tt-kind-badge is-${item.kind.toLowerCase()}`}>
                                  {item.kind === 'PROGRAM' ? '강좌 추천' : '대관 추천'}
                                </span>
                                <span className="ai-tt-time">{item.startTime}~{item.endTime}</span>
                              </div>
                              <h4>{item.title}</h4>
                              <p className="ai-tt-center">
                                {item.centerName} · {item.sportOrType}
                                {formatWon(item.fee) ? ` · ${formatWon(item.fee)}` : ''}
                              </p>
                              <p className="ai-tt-reason">{item.reason}</p>
                              <a className="portal-button ai-tt-link" href={item.href}>
                                {item.kind === 'PROGRAM' ? '수강 신청하기' : '시설 대관하기'}
                              </a>
                            </article>
                          )
                        ))
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
