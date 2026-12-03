import { useRef } from 'react';
import InfoPageLayout from '../../Components/InfoPageLayout.jsx';
import PortalIcon from '../../Components/PortalIcon.jsx';
import IntroLocationContent from '../../Components/CenterIntro/IntroLocationContent.jsx';
import './CenterIntroPage.css';
const tabs=[['greeting','인사말'],['services','주요 서비스'],['location','찾아오시는 길']];
const services=[['centers','pin','센터 찾기/등록','주변 위치 찾기나 검색으로 이용할 스포츠센터를 등록하거나 내 센터 입점을 신청할 수 있습니다.','바로가기'],['programs','calendar','수강 신청','내가 등록한 센터의 프로그램과 모집 일정을 확인하고 신청할 수 있습니다.','자세히 보기'],['facilities','court','시설 대관','내가 등록한 센터의 체육시설 이용 가능 시간을 확인하고 예약할 수 있습니다.','자세히 보기'],['schedules','check','센터 일정','내가 등록한 센터의 프로그램 일정과 시설 이용 가능 시간을 확인하세요.','자세히 보기'],['events','tag','할인/혜택','내가 등록한 센터별 할인 및 이벤트 안내를 확인할 수 있습니다.','자세히 보기'],['center-register','user','내 센터 등록','내 스포츠센터 입점 등록을 신청하고 심사 결과를 확인할 수 있습니다.','내 센터 등록 신청']];
const tabHref=tab=>tab==='greeting'?'#/center-intro':`#/center-intro/${tab}`;
export default function CenterIntroPage({ tab='greeting' }) {
  const selected=tabs.some(([key])=>key===tab)?tab:'greeting';
  const links=useRef([]);
  function keydown(event,index) {
    const next=event.key==='ArrowRight'?(index+1)%tabs.length:event.key==='ArrowLeft'?(index+tabs.length-1)%tabs.length:event.key==='Home'?0:event.key==='End'?tabs.length-1:null;
    if(next===null)return;
    event.preventDefault();links.current[next]?.click();links.current[next]?.focus();
  }
  return <InfoPageLayout title="센터 소개" eyebrow="ABOUT PLAYON" active="center-intro" className="center-intro-page">
    <div className="intro-tab-scroll"><div className="intro-tabs" role="tablist" aria-label="센터 소개">{tabs.map(([key,label],index)=><a key={key} ref={element=>{links.current[index]=element;}} id={`intro-tab-${key}`} role="tab" href={tabHref(key)} aria-selected={selected===key} aria-controls={`intro-panel-${key}`} tabIndex={selected===key?0:-1} onKeyDown={event=>keydown(event,index)}>{label}</a>)}</div></div>
    {tabs.map(([key])=><section key={key} className="intro-tab-panel" role="tabpanel" id={`intro-panel-${key}`} aria-labelledby={`intro-tab-${key}`} hidden={selected!==key} tabIndex={selected===key?0:-1}>
      {selected===key && (key==='greeting'?<Greeting />:key==='services'?<div className="center-intro-services">{services.map(([route,icon,title,text,action])=><article className="portal-panel" key={route}><PortalIcon name={icon} /><h2>{title}</h2><p>{text}</p><a className="portal-button" href={`#/${route}`}>{action}</a></article>)}</div>:<IntroLocationContent />)}
    </section>)}
  </InfoPageLayout>;
}
function Greeting() {
  return <section className="portal-panel center-intro-summary"><p className="intro-brand-line">PLAYON · SPORTS PLATFORM</p><h2>우리 동네의 스포츠를,<br />하나의 플랫폼에서.</h2><p>PLAYON은 여러 지역의 독립 스포츠센터와 이용자를 연결하는 스포츠센터 통합 검색·예약 플랫폼입니다. 모든 센터를 직접 운영하는 서비스가 아닙니다.</p><p>운동할 곳을 찾고, 나에게 맞는 프로그램과 시설 정보를 살펴보며, 이용 내역을 관리하는 과정을 더 편리하게 연결하고자 합니다.</p><p>다양한 운동 프로그램과 공간을 통해 건강하고 활기찬 스포츠 생활을 이어갈 수 있도록 돕겠습니다.</p><div className="info-links"><a href="#/centers">센터 찾기/등록</a><a href="#/center-intro/services">주요 서비스 보기</a></div></section>;
}
