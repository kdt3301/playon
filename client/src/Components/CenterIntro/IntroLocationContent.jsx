import KakaoMap from '../KakaoMap/KakaoMap.jsx';
import '../../Pages/LocationPage/LocationPage.css';
export default function IntroLocationContent() {
  return <><aside className="info-note"><strong>위치 안내</strong><p>연성대학교는 지도 안내의 기준 장소이며, PLAYON 본사 또는 운영 사업장이 아닙니다.</p></aside><section className="portal-panel location-details"><h2>찾아오시는 길 안내</h2><dl><div><dt>기준 장소</dt><dd>연성대학교</dd></div><div><dt>주소</dt><dd>경기도 안양시 만안구 양화로37번길 34</dd></div></dl></section><KakaoMap /></>;
}
