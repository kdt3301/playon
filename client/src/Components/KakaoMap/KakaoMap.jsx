import { useEffect, useRef, useState } from 'react';
import { mountKakaoMap } from '../../Services/mapApi.js';
import { projectLocation } from '../../Services/projectLocation.js';
import '../Map/LocationMap.css';
import './KakaoMap.css';

const appKey = import.meta.env.VITE_KAKAO_MAP_KEY?.trim() || '';
export default function KakaoMap({ location = projectLocation }) {
  const canvas = useRef(null);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const current = result?.attempt === attempt && result.location === location ? result : null;
  const status = !appKey ? 'unavailable' : current?.status || 'loading';
  useEffect(() => {
    if (!appKey) return;
    const controller = new AbortController();
    let active = true;
    let dispose;
    mountKakaoMap(canvas.current, { appKey, location, signal: controller.signal })
      .then(cleanup => {
        if (!active) { cleanup(); return; }
        dispose = cleanup;
        setResult({ attempt, location, status: 'ready' });
      })
      .catch(error => {
        if (active && error.name !== 'AbortError') setResult({ attempt, location, status: 'error', message: error.message });
      });
    return () => { active = false; controller.abort(); dispose?.(); };
  }, [attempt, location]);
  return <section className="location-map kakao-map" aria-label={`${location.name} 기준 위치 지도`} data-map-status={status}>
    <div ref={canvas} className={`kakao-map-canvas${status === 'ready' ? ' is-ready' : ''}`} aria-label={`${location.name} 지도와 확대·축소 컨트롤`} aria-hidden={status !== 'ready'} />
    {status !== 'ready' && <div className="location-map-placeholder kakao-map-feedback" role={status === 'error' ? 'alert' : 'status'}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" /><circle cx="12" cy="10" r="2.5" /></svg>
      <h2>{status === 'unavailable' ? '지도 연결을 준비 중입니다.' : status === 'error' ? '지도를 표시하지 못했습니다.' : '지도를 불러오는 중입니다.'}</h2>
      <p>{status === 'unavailable' ? '지도를 현재 표시할 수 없습니다.' : status === 'error' ? current.message : '기준 주소의 위치를 확인하고 있습니다.'}</p>
      {status === 'unavailable' && <><p>카카오맵 연동 후 위치 지도를 제공할 예정입니다.</p><small>현재 화면은 실제 지도가 아닙니다.</small></>}
      {status === 'error' && <button type="button" onClick={() => setAttempt(value => value + 1)}>다시 시도</button>}
    </div>}
  </section>;
}
