import { loadKakaoMaps, resolveMapPosition } from './mapApi.js';
// 기존 공유 SDK/주소 검색을 재사용합니다. 사용자가 주소 확인을 요청한 경우에만 호출합니다.
export async function resolveCenterAddress(address, signal) {
  const key=import.meta.env.VITE_KAKAO_MAP_KEY?.trim();
  if(!key) throw new Error('주소 좌표 확인 API 설정이 없습니다. 좌표 없이 신청할 수 있으며 거리 검색에서는 제외됩니다.');
  const maps=await loadKakaoMaps(key);
  const position=await resolveMapPosition(maps,{address},signal);
  return { address,latitude:position.getLat(),longitude:position.getLng() };
}
