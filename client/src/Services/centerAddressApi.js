import { loadKakaoMaps, resolveMapPosition, searchKakaoPlaces } from './mapApi.js';

export function getKakaoMapKey() {
  return import.meta.env.VITE_KAKAO_MAP_KEY?.trim() || '';
}

// 카카오맵 SDK(services)로 실제 등록된 스포츠센터/장소 및 도로명 주소를 검색합니다.
export async function searchCenterLocations(keyword, signal) {
  const key = getKakaoMapKey();
  if (!key) {
    throw new Error('카카오맵 JavaScript 키(VITE_KAKAO_MAP_KEY)가 설정되지 않아 위치 검색을 사용할 수 없습니다.');
  }
  return searchKakaoPlaces(key, keyword, signal);
}

// 기존 공유 SDK/주소 검색을 재사용합니다.
export async function resolveCenterAddress(address, signal) {
  const key = getKakaoMapKey();
  if (!key) throw new Error('카카오맵 JavaScript 키(VITE_KAKAO_MAP_KEY)가 설정되지 않았습니다.');
  const maps = await loadKakaoMaps(key);
  const position = await resolveMapPosition(maps, { address }, signal);
  return { address, latitude: Number(position.getLat().toFixed(7)), longitude: Number(position.getLng().toFixed(7)) };
}
