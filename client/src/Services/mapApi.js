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

function validLatLng(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng)
    && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
    && !(lat === 0 && lng === 0);
}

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
        if (!validLatLng(lat, lng)) {
          finish(new Error('주소 조회 결과의 좌표가 올바르지 않습니다.'));
          return;
        }
        finish(null, new maps.LatLng(lat, lng));
      });
    } catch { finish(new Error('주소 위치 조회를 초기화하지 못했습니다.')); }
  });
}

function runKakaoService(executor, signal, timeoutMessage) {
  checkAbort(signal);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error(timeoutMessage)), TIMEOUT);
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
      executor(finish);
    } catch {
      finish(new Error('카카오맵 위치 검색을 초기화하지 못했습니다.'));
    }
  });
}

// 카카오맵 services 라이브러리로 실제 등록된 장소(키워드) + 도로명/지번 주소를 함께 검색합니다.
export async function searchKakaoPlaces(appKey, keyword, signal) {
  const query = typeof keyword === 'string' ? keyword.trim() : '';
  if (!query) return [];
  const maps = await loadKakaoMaps(appKey);
  checkAbort(signal);

  const searchKeyword = maps.services?.Places
    ? runKakaoService(finish => {
      new maps.services.Places().keywordSearch(query, (data, status) => {
        if (status === maps.services.Status.OK) {
          finish(null, (data || []).map(item => {
            const latitude = Number(Number(item.y).toFixed(7));
            const longitude = Number(Number(item.x).toFixed(7));
            const roadAddress = item.road_address_name || '';
            const jibunAddress = item.address_name || '';
            const address = roadAddress || jibunAddress;
            return {
              id: `place-${item.id || `${address}-${latitude}-${longitude}`}`,
              placeName: item.place_name || '',
              roadAddress,
              jibunAddress,
              address,
              category: item.category_group_name || item.category_name?.split(' > ').slice(-1)[0] || '',
              latitude,
              longitude,
              source: 'place',
            };
          }));
          return;
        }
        if (status === maps.services.Status.ZERO_RESULT) { finish(null, []); return; }
        finish(new Error('장소 검색에 실패했습니다.'));
      });
    }, signal, '장소 검색 시간이 초과되었습니다.')
    : Promise.resolve([]);

  const searchAddress = maps.services?.Geocoder
    ? runKakaoService(finish => {
      new maps.services.Geocoder().addressSearch(query, (data, status) => {
        if (status === maps.services.Status.OK) {
          finish(null, (data || []).map((item, index) => {
            const latitude = Number(Number(item.y).toFixed(7));
            const longitude = Number(Number(item.x).toFixed(7));
            const roadAddress = item.road_address?.address_name || '';
            const jibunAddress = item.address?.address_name || item.address_name || '';
            const address = roadAddress || jibunAddress;
            return {
              id: `addr-${index}-${address}-${latitude}-${longitude}`,
              placeName: item.road_address?.building_name || '',
              roadAddress,
              jibunAddress,
              address,
              category: '도로명 주소',
              latitude,
              longitude,
              source: 'address',
            };
          }));
          return;
        }
        if (status === maps.services.Status.ZERO_RESULT) { finish(null, []); return; }
        finish(new Error('주소 검색에 실패했습니다.'));
      });
    }, signal, '주소 검색 시간이 초과되었습니다.')
    : Promise.resolve([]);

  const [placeRes, addrRes] = await Promise.allSettled([searchKeyword, searchAddress]);
  checkAbort(signal);

  if (placeRes.status === 'rejected' && addrRes.status === 'rejected') {
    throw placeRes.reason || addrRes.reason || new Error('지도 위치 검색에 실패했습니다.');
  }

  const combined = [
    ...(placeRes.status === 'fulfilled' ? placeRes.value : []),
    ...(addrRes.status === 'fulfilled' ? addrRes.value : []),
  ];

  const seen = new Set();
  const results = [];
  for (const item of combined) {
    if (!item.address || !validLatLng(item.latitude, item.longitude)) continue;
    const key = `${item.placeName}|${item.address}|${item.latitude.toFixed(5)}|${item.longitude.toFixed(5)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    results.push(item);
    if (results.length >= 12) break;
  }
  return results;
}

function attachMapCanvas(container, maps, position, title, { showLabel = false } = {}) {
  let map;
  let marker;
  let overlay;
  let zoom;
  let observer;
  const dispose = () => {
    observer?.disconnect();
    overlay?.setMap(null);
    marker?.setMap(null);
    if (map && zoom) map.removeControl(zoom);
    container.replaceChildren();
    map = null; marker = null; overlay = null; zoom = null; observer = null;
  };
  try {
    map = new maps.Map(container, { center: position, level: 3 });
    marker = new maps.Marker({ map, position, title });
    if (showLabel && title && maps.CustomOverlay) {
      const bubble = document.createElement('div');
      bubble.className = 'center-map-marker-label';
      bubble.textContent = title;
      overlay = new maps.CustomOverlay({
        map,
        position,
        content: bubble,
        yAnchor: 2.35,
      });
    }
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

export async function mountKakaoMap(container, { appKey, location, signal }) {
  const maps = await loadKakaoMaps(appKey);
  checkAbort(signal);
  const position = await resolveMapPosition(maps, location, signal);
  checkAbort(signal);
  return attachMapCanvas(container, maps, position, location.name);
}

// 이미 확인된 위도·경도로 미니 지도에 선택 위치 마커를 표시합니다.
export async function mountCoordinateMap(container, { appKey, latitude, longitude, title = '선택한 센터 위치', signal }) {
  if (!validLatLng(latitude, longitude)) throw new Error('표시할 위치 좌표가 올바르지 않습니다.');
  const maps = await loadKakaoMaps(appKey);
  checkAbort(signal);
  const position = new maps.LatLng(latitude, longitude);
  return attachMapCanvas(container, maps, position, title);
}

// 센터 상세 지도: 저장된 좌표 우선 사용 → 좌표가 없으면 주소를 Geocoder.addressSearch()로 변환해 마커·센터명 표시
export async function mountCenterMap(container, { appKey, center, signal }) {
  const maps = await loadKakaoMaps(appKey);
  checkAbort(signal);
  const hasLat = center?.latitude !== null && center?.latitude !== undefined && center?.latitude !== '';
  const hasLng = center?.longitude !== null && center?.longitude !== undefined && center?.longitude !== '';
  const lat = Number(center?.latitude);
  const lng = Number(center?.longitude);

  let position;
  if (hasLat && hasLng && validLatLng(lat, lng)) {
    position = new maps.LatLng(lat, lng);
  } else if (typeof center?.address === 'string' && center.address.trim()) {
    position = await resolveMapPosition(maps, { address: center.address.trim() }, signal);
    checkAbort(signal);
  } else {
    throw new Error('센터 주소 정보가 없어 지도를 표시할 수 없습니다.');
  }
  return attachMapCanvas(container, maps, position, center?.name || '스포츠센터', { showLabel: true });
}
