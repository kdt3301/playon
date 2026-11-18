import { isValidPosition } from '../Utils/centerSearch.js';
export function locationErrorMessage(error) {
  if (error.code === 1) return '위치 권한이 거부되었습니다. 브라우저의 위치 권한 설정을 확인해 주세요. 전체 목록을 표시합니다.';
  if (error.code === 3) return '위치 확인 시간이 초과되었습니다. 다시 시도해 주세요. 전체 목록을 표시합니다.';
  return '현재 위치를 확인하지 못했습니다. 전체 목록을 표시합니다.';
}

// 사용자가 토글을 켠 경우에만 호출합니다. 위치를 저장하거나 서버에 전송하지 않습니다.
export function requestCurrentPosition({ geolocation = globalThis.navigator?.geolocation, secure = globalThis.isSecureContext } = {}) {
  if (secure === false) return Promise.reject(new Error('위치 기능은 HTTPS 또는 localhost 환경에서 사용할 수 있습니다. 전체 목록을 표시합니다.'));
  if (!geolocation) return Promise.reject(new Error('이 브라우저에서 위치 기능을 사용할 수 없습니다. 전체 목록을 표시합니다.'));
  return new Promise((resolve, reject) => {
    geolocation.getCurrentPosition(result => {
      const position = { latitude: result.coords.latitude, longitude: result.coords.longitude };
      if (!isValidPosition(position)) { reject(new Error('올바른 위치를 확인하지 못했습니다. 전체 목록을 표시합니다.')); return; }
      resolve(position);
    }, error => reject(new Error(locationErrorMessage(error))), { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
  });
}
