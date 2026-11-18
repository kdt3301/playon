import { attachCenterMap } from '../Utils/centerMapAssets.js';
// 실제 존재하는 PNG만 Vite가 URL로 변환합니다. 파일이 0개여도 빈 객체로 정상 빌드됩니다.
const assets=import.meta.glob('../Assets/CenterMaps/CenterMap*.png',{eager:true,query:'?url',import:'default'});
export const withCenterMapAssets=center=>attachCenterMap(center,assets);
