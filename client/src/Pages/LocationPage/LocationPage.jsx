import CenterIntroPage from '../CenterIntroPage/CenterIntroPage.jsx';
// 이전 지도 페이지 import의 호환성을 유지합니다. 지도는 보이는 탭에서만 마운트합니다.
export default function LocationPage() { return <CenterIntroPage tab="location" />; }
