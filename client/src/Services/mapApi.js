let sdkPromise;
let sdkKey;
const TIMEOUT = 15000;

export function getMapAvailability(appKey = '') {
  return appKey.trim()
    ? { status: 'configured', reason: null }
    : { status: 'unavailable', reason: 'missing-key' };
}

function abortError() { return new DOMException('지도 요청이 취소되었습니다.', 'AbortError'); }
function checkAbort(signal) { if (signal?.aborted) throw abortError(); }

// SDK는 페이지 이동/StrictMode 재실행에도 한 번만 로드합니다. 성공한 공유 SDK는 유지합니다.
export function loadKakaoMaps(appKey) {
  if (!appKey?.trim()) return Promise.reject(new Error('카카오맵 JavaScript 키가 설정되지 않았습니다.'));
  if (sdkPromise) {
    if (sdkKey !== appKey) return Promise.reject(new Error('지도 키 변경 후 페이지를 새로고침해 주세요.'));
    return sdkPromise;
  }
  sdkKey = appKey;
  sdkPromise = new Promise((resolve, reject) => {
    let settled = false;
    const script = document.createElement('script');
    const timer = setTimeout(() => fail(), TIMEOUT);
    function cleanup() { clearTimeout(timer); script.onload = null; script.onerror = null; }
    function fail() {
      if (settled) return;
      settled = true;
      cleanup();
      script.remove();
      sdkPromise = undefined;
      sdkKey = undefined;
      reject(new Error('카카오맵을 불러오지 못했습니다. JavaScript 키, 등록 도메인과 지도 API 사용 설정을 확인해 주세요.'));
    }
    script.async = true;
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(appKey)}&autoload=false&libraries=services`;
    script.onerror = fail;
    script.onload = () => {
      try {
        if (!window.kakao?.maps?.load) { fail(); return; }
        window.kakao.maps.load(() => {
          if (settled) return;
          if (!window.kakao.maps.services?.Geocoder) { fail(); return; }
          settled = true;
          cleanup();
          resolve(window.kakao.maps);
        });
      } catch { fail(); }
    };
    document.head.appendChild(script);
  });
  return sdkPromise;
}

// 서버 위치 데이터가 준비되면 이 화면용 모델로 매핑할 수 있습니다. 임의 좌표는 사용하지 않습니다.
export function resolveMapPosition(maps, location, signal) {
  checkAbort(signal);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error('주소 위치 조회 시간이 초과되었습니다.')), TIMEOUT);
    const onAbort = () => finish(abortError());
    let settled = false;
    function finish(error, value) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      if (error) reject(error); else resolve(value);
    }
    signal?.addEventListener('abort', onAbort, { once: true });
    try {
      new maps.services.Geocoder().addressSearch(location.address, (results, status) => {
        if (status !== maps.services.Status.OK || !results?.length) {
          finish(new Error('기준 주소의 지도 위치를 찾지 못했습니다.'));
          return;
        }
        const lat = Number(results[0].y);
        const lng = Number(results[0].x);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
          finish(new Error('주소 조회 결과의 좌표가 올바르지 않습니다.'));
          return;
        }
        finish(null, new maps.LatLng(lat, lng));
      });
    } catch { finish(new Error('주소 위치 조회를 초기화하지 못했습니다.')); }
  });
}

export async function mountKakaoMap(container, { appKey, location, signal }) {
  const maps = await loadKakaoMaps(appKey);
  checkAbort(signal);
  const position = await resolveMapPosition(maps, location, signal);
  checkAbort(signal);
  let map;
  let marker;
  let zoom;
  let observer;
  const dispose = () => {
    observer?.disconnect();
    marker?.setMap(null);
    if (map && zoom) map.removeControl(zoom);
    container.replaceChildren();
    map = null; marker = null; zoom = null; observer = null;
  };
  try {
    map = new maps.Map(container, { center: position, level: 3 });
    marker = new maps.Marker({ map, position, title: location.name });
    zoom = new maps.ZoomControl();
    map.addControl(zoom, maps.ControlPosition.RIGHT);
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        if (!map) return;
        const center = map.getCenter();
        map.relayout();
        map.setCenter(center);
      });
      observer.observe(container);
    }
    return dispose;
  } catch {
    dispose();
    throw new Error('지도를 초기화하지 못했습니다. 설정을 확인하고 다시 시도해 주세요.');
  }
}
