import { publishFixture } from './helpers/publication.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { koreaToday } from '../src/Utils/programs.js';
test('common confirmation summaries and member reservation numbers connect to protected detail and existing management',async()=>{
 const server=await createServer({root:fileURLToPath(new URL('../',import.meta.url)),server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 try{
  const load=async path=>(await server.ssrLoadModule(path)).default,render=(component,props={})=>renderToStaticMarkup(createElement(component,props));
  const Confirm=await load('/src/Components/AdminConfirm.jsx'),Reservations=await load('/src/Pages/ReservationPage/ReservationPage.jsx'),My=await load('/src/Pages/MyPage/MyPage.jsx'),Main=await load('/src/Pages/MainPage/MainPage.jsx');
  for(const [title,label,summary] of [['시설 예약 확인','예약 확인',[['센터명','센터 A'],['시설명','시설 A'],['예약 날짜','2027-01-01'],['예약 시간','10:00 ~ 11:00'],['예상 이용 금액','10,000원']]],['수강 신청 확인','수강 신청',[['프로그램명','프로그램 A'],['센터명','센터 A'],['운영 기간','2027-01-01 ~ 2027-02-01'],['수업 요일 및 시간','월 10:00 ~ 11:00'],['수강료','10,000원']]],['상담 신청 확인','상담 접수',[['프로그램명','프로그램 A'],['센터명','센터 A'],['상담 방식','전화 상담'],['희망 연락 시간대','오후']]]]){
   const html=render(Confirm,{title,confirmLabel:label,description:'내용을 확인해 주세요.',summary});assert.ok(html.includes(`>${label}</button>`));assert.ok(html.includes('admin-confirm-summary'));for(const [key,value] of summary){assert.ok(html.includes(`<dt>${key}</dt>`));assert.ok(html.includes(`<dd>${value}</dd>`));}assert.equal(html.includes('완료되었습니다'),false);assert.ok(html.includes('결제·환불은 진행되지 않습니다.'));
  }
  const {sessionStore}=await server.ssrLoadModule('/src/Services/sessionStore.js');sessionStore.getServerSnapshot=sessionStore.getSnapshot;
  const {programStore}=await server.ssrLoadModule('/src/Services/programState.js');programStore.getServerSnapshot=programStore.getSnapshot;
  const programs=await server.ssrLoadModule('/src/Services/programApi.js'),facilities=await server.ssrLoadModule('/src/Services/facilityApi.js'),consult=await server.ssrLoadModule('/src/Services/consultationApi.js');
  await sessionStore.loginMockOperator();const today=koreaToday(),future=koreaToday(new Date(Date.now()+30*86400000)),file=new File(['test'],'test.png',{type:'image/png'});
  const values={name:'RESERVATION-UI-QA',centerId:'mock-anyang',sport:'헬스',description:'test',fee:10000,startDate:today,endDate:future,weekdays:[0,1,2,3,4,5,6],startTime:'10:00',endTime:'11:00',capacity:10,applicationStart:`${today}T00:00`,applicationEnd:`${future}T23:59`};
  const program=await programs.manageProgram({values,file}),resource=await facilities.saveFacility({values:{name:'FACILITY-UI-QA',centerId:'mock-anyang',type:'체육관',description:'test',hourlyFee:10000,weekdays:[0,1,2,3,4,5,6],openTime:'09:00',closeTime:'21:00',slotMinutes:60,rules:'test'},file}),cp=await programs.manageProgram({values:{...values,name:'CONSULTATION-UI-QA',applicationType:'consultation'},file});await publishFixture(server,'program',program.id);await publishFixture(server,'program',cp.id);await publishFixture(server,'facility',resource.id);
  await sessionStore.logout();assert.ok(render(Reservations).includes('일반 회원 로그인이 필요합니다.'));await sessionStore.loginMock();
  const course=await programs.applyProgram(program.id),booking=await facilities.reserveFacility({id:resource.id,draft:{date:future,startTime:'10:00',endTime:'11:00'}}),c=await consult.requestConsultation({programId:cp.id,values:{contact:'010-0000-0000',consultationMethod:'전화 상담',consent:true}});
  const list=render(Reservations),visible=list.replace(/<[^>]*>/g,'');assert.equal(visible.includes('예약 ID'),false);assert.equal(visible.includes('enrollment-'),false);assert.equal(visible.includes('facility-reservation-'),false);assert.equal(visible.includes('예시 데이터'),false);assert.equal(list.includes('reservation-example'),false);assert.ok(visible.includes('F-L-'));
  for(const row of [course,booking,c]){assert.ok(list.includes(row.displayNumber));assert.ok(render(My).includes(row.displayNumber));const detail=render(Reservations,{id:row.displayNumber});assert.ok(detail.includes(row.displayNumber));assert.ok(detail.includes('신청 상태'));assert.ok(detail.includes('센터명'));}
  assert.ok(render(Reservations,{id:booking.id}).includes('예약 변경'));assert.ok(render(Reservations,{id:course.id}).includes('신청 취소'));assert.ok(render(Reservations,{id:c.id}).includes('상담 취소'));assert.ok(render(Main).includes('S-'));assert.ok(render(Main).includes('상담 접수'));
  await sessionStore.logout();assert.equal(render(Reservations,{id:booking.id}).includes(booking.displayNumber),false);
 }finally{await server.close();}
});
