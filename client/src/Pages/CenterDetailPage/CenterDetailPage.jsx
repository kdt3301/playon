import { useState } from 'react';
import PortalLayout from '../../Components/PortalLayout.jsx';
import useCenterApplications from '../../Hooks/useCenterApplications.js';
import { centerDetailData } from '../../Utils/centerDetail.js';
import './CenterDetailPage.css';
export default function CenterDetailPage({ id }) {
  const {approvedCenters}=useCenterApplications();
  const center=approvedCenters.find(item=>item.id===id);
  return <PortalLayout active="centers"><main className="portal-content center-detail-page"><a className="portal-back" href="#/centers">← 센터 찾기</a>{center?<CenterDetail center={center} />:<section className="portal-panel"><h1>센터를 찾을 수 없습니다.</h1><p>공개된 센터 정보를 확인해 주세요.</p></section>}</main></PortalLayout>;
}
export function CenterDetail({center}) {
  const info=centerDetailData(center);
  return <><div className="portal-page-heading"><h1>{center.name}</h1></div><section className="portal-panel center-detail-content">
    <StaticLocationImage key={`${center.id}-${info.staticMapImage}`} src={info.staticMapImage} name={center.name} />
    <p className="center-detail-address">{center.address}{center.detailAddress&&` ${center.detailAddress}`}</p>
    <dl className="center-detail-hours"><div><dt>평일 운영시간</dt><dd>{info.weekdayHours}</dd></div><div><dt>주말 운영시간</dt><dd>{info.weekendHours}</dd></div>{info.commonHours&&<div><dt>등록 운영시간</dt><dd>{info.commonHours}<small>평일·주말 구분 확인 중</small></dd></div>}{info.holidays&&<div><dt>휴무일</dt><dd>{info.holidays}</dd></div>}</dl>
  </section></>;
}
function StaticLocationImage({src,name}) {
  const [failed,setFailed]=useState(false);
  return <div className="center-detail-map">{src&&!failed?<img src={src} alt={`${name} 위치 지도`} onError={()=>setFailed(true)} />:<div className="center-detail-map-empty" role="status">위치 이미지 준비 중</div>}</div>;
}
