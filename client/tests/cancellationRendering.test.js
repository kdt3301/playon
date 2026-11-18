import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { koreaToday } from '../src/Utils/programs.js';
import { publishFixture } from './helpers/publication.js';
test('shared cancellation immediately updates member default view, home, program detail and catalog, and restores after reload',async()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),bytes=new Map(),servers=[];
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>bytes.get(k)??null,setItem:(k,v)=>bytes.set(k,v)}});
 async function page(){const server=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});servers.push(server);const load=p=>server.ssrLoadModule(p),{sessionStore}=await load('/src/Services/sessionStore.js'),{programStore}=await load('/src/Services/programState.js'),api=await load('/src/Services/programApi.js'),manage=await load('/src/Services/memberManagementApi.js');sessionStore.getServerSnapshot=sessionStore.getSnapshot;programStore.getServerSnapshot=programStore.getSnapshot;const Program=(await load('/src/Pages/ProgramPage/ProgramPage.jsx')).default,Home=(await load('/src/Pages/MainPage/MainPage.jsx')).default,My=(await load('/src/Pages/MyPage/MyPage.jsx')).default,Reservation=(await load('/src/Pages/ReservationPage/ReservationPage.jsx')).default;return{server,sessionStore,programStore,api,manage,Program,Home,My,Reservation};}
 const render=(component,props={})=>renderToStaticMarkup(createElement(component,props));
 try{
  let current=await page();await current.sessionStore.loginMockOperator();const today=koreaToday(),future=koreaToday(new Date(Date.now()+30*86400000));
  const program=await current.api.manageProgram({values:{name:'취소동기화검수프로그램',centerId:'mock-anyang',sport:'헬스',description:'격리 테스트',fee:1000,startDate:today,endDate:future,weekdays:[0,1,2,3,4,5,6],startTime:'10:00',endTime:'11:00',capacity:2,applicationStart:`${today}T00:00`,applicationEnd:`${future}T23:59`},file:new File(['image'],'test.png',{type:'image/png'})});await publishFixture(current.server,'program',program.id);
  await current.sessionStore.logout();await current.sessionStore.loginMock();const application=await current.api.applyProgram(program.id);assert.ok(render(current.Program,{id:program.id}).includes('신청한 프로그램'));
  await current.manage.runMemberManagement({isMock:true,command:{type:'cancel-enrollment',id:application.id}});
  for(const props of [{},{id:program.id}]){const html=render(current.Program,props);assert.equal(html.includes('신청한 프로그램'),false);assert.ok(html.includes('신청 0명 / 정원 2명 · 잔여 2석'));assert.ok(html.includes('>수강 신청</button>'));}
  const home=render(current.Home),preview=home.slice(home.indexOf('dashboard-reservations'),home.indexOf('dashboard-notices'));assert.equal(preview.includes(program.name),false);assert.ok(preview.includes('0건'));assert.equal(preview.includes('예시 데이터'),false);
  const my=render(current.My);assert.equal(my.includes(program.name),false);assert.equal((my.match(/>진행 중<\/button>/g)||[]).length,2);assert.equal((my.match(/>취소 내역<\/button>/g)||[]).length,2);assert.equal(my.includes('예시 3건 별도'),false);
  const detail=render(current.Reservation,{id:application.id});assert.ok(detail.includes(application.displayNumber));assert.ok(detail.includes('취소 일시'));assert.ok(detail.includes('취소 완료'));
  const key='playon.dev.programsAndReservations.v1',before=bytes.get(key);current=await page();await current.sessionStore.loginMock();assert.equal(bytes.get(key),before);assert.ok(render(current.Reservation,{id:application.id}).includes('취소 완료'));assert.equal(render(current.Program,{id:program.id}).includes('신청한 프로그램'),false);assert.ok(await current.api.applyProgram(program.id));
 }finally{for(const server of servers)await server.close();if(original)Object.defineProperty(globalThis,'localStorage',original);else delete globalThis.localStorage;}
});
