import { publishFixture } from './helpers/publication.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { koreaToday,programSessions } from '../src/Utils/programs.js';

test('QA C04 empty notices transition through create/edit/delete on home and list with distinct query states',async()=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),disk=new Map();
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>disk.get(key)??null,setItem:(key,value)=>disk.set(key,value)}});
 const server=await createServer({root:fileURLToPath(new URL('../',import.meta.url)),server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 try{
  const {sessionStore}=await server.ssrLoadModule('/src/Services/sessionStore.js');sessionStore.getServerSnapshot=sessionStore.getSnapshot;
  const api=await server.ssrLoadModule('/src/Services/noticeApi.js');api.noticeStore.getServerSnapshot=api.noticeStore.getSnapshot;
  const {default:Main}=await server.ssrLoadModule('/src/Pages/MainPage/MainPage.jsx'),{default:Notices}=await server.ssrLoadModule('/src/Pages/NoticePage/NoticePage.jsx');
  const render=Component=>renderToStaticMarkup(createElement(Component));const empty='등록된 공지사항이 없습니다.';
  assert.ok(render(Main).includes(empty));assert.ok(render(Notices).includes(empty));
  await sessionStore.loginMockAdmin();const notice=await api.createNotice({title:'QA_NOTICE_CREATED',content:'QA body'});
  assert.ok(render(Main).includes('QA_NOTICE_CREATED'));assert.ok(render(Notices).includes('QA_NOTICE_CREATED'));assert.equal(render(Main).includes(empty),false);
  await api.updateNotice({id:notice.id,title:'QA_NOTICE_EDITED',content:'Updated'});assert.ok(render(Main).includes('QA_NOTICE_EDITED'));await api.deleteNotice({id:notice.id});
  assert.ok(render(Main).includes(empty));assert.ok(render(Notices).includes(empty));
  const {default:QueryState}=await server.ssrLoadModule('/src/Components/QueryState.jsx');const renderQuery=status=>renderToStaticMarkup(createElement(QueryState,{query:{status,data:[],reload:()=>{}},emptyText:empty,pendingText:'NOT_CONNECTED'},()=>createElement('p',null,'ROWS')));
  assert.ok(renderQuery('empty').includes(empty));assert.equal(renderQuery('loading').includes(empty),false);assert.ok(renderQuery('unavailable').includes('NOT_CONNECTED'));assert.equal(renderQuery('error').includes(empty),false);
 }finally{await server.close();if(previous)Object.defineProperty(globalThis,'localStorage',previous);else delete globalThis.localStorage;}
});

test('QA C05 operator registration renders while member-only profile and admin access stay protected; center sports UI uses data',async()=>{
 const server=await createServer({root:fileURLToPath(new URL('../',import.meta.url)),server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 try{
  const {sessionStore}=await server.ssrLoadModule('/src/Services/sessionStore.js');sessionStore.getServerSnapshot=sessionStore.getSnapshot;
  const {default:Registration}=await server.ssrLoadModule('/src/Pages/CenterRegistrationPage/CenterRegistrationPage.jsx');
  const {default:MemberAccess}=await server.ssrLoadModule('/src/Components/MemberAccess.jsx'),{default:AdminAccess}=await server.ssrLoadModule('/src/Components/AdminAccess.jsx');
  const render=(Component,props={})=>renderToStaticMarkup(createElement(Component,props));
  assert.equal(render(Registration).includes('id="center-name"'),false);await sessionStore.loginMockOperator();
  assert.ok(render(Registration).includes('id="center-name"'));assert.ok(render(Registration).includes('href="#/operator"'));
  assert.equal(renderToStaticMarkup(createElement(MemberAccess,null,'PRIVATE_MEMBER')).includes('PRIVATE_MEMBER'),false);assert.equal(renderToStaticMarkup(createElement(AdminAccess,null,'PRIVATE_ADMIN')).includes('PRIVATE_ADMIN'),false);
  await sessionStore.logout();await sessionStore.loginMock();assert.ok(render(Registration).includes('id="center-name"'));await sessionStore.logout();await sessionStore.loginMockAdmin();assert.equal(render(Registration).includes('id="center-name"'),false);
  const {default:Finder}=await server.ssrLoadModule('/src/Pages/CenterFinderPage/CenterFinderPage.jsx');const html=render(Finder);assert.ok(html.includes('id="center-sport"'));assert.ok(html.includes('value="수영"'));assert.ok(html.includes('value="클라이밍"'));assert.ok(html.includes('검색 결과 <strong>8개'));
 }finally{await server.close();}
});

test('QA C03 program detail, my page and home render first session instead of the period boundary',async()=>{
 const server=await createServer({root:fileURLToPath(new URL('../',import.meta.url)),server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 try{
  const {sessionStore}=await server.ssrLoadModule('/src/Services/sessionStore.js');sessionStore.getServerSnapshot=sessionStore.getSnapshot;
  const api=await server.ssrLoadModule('/src/Services/programApi.js');const {programStore}=await server.ssrLoadModule('/src/Services/programState.js');programStore.getServerSnapshot=programStore.getSnapshot;
  const today=koreaToday(),later=days=>new Date(Date.parse(today)+days*86400000).toISOString().slice(0,10);
  const values={name:'QA_SESSION_RENDER',centerId:'mock-anyang',sport:'수영',description:'격리 검사',fee:1000,startDate:later(30),endDate:later(44),weekdays:[(new Date(later(30)).getUTCDay()+3)%7],startTime:'10:00',endTime:'11:00',capacity:3,applicationStart:`${today}T00:00`,applicationEnd:`${later(29)}T23:59`};
  const first=programSessions(values).firstSessionDate;assert.notEqual(first,values.startDate);
  await sessionStore.loginMockOperator();const program=await api.manageProgram({values,file:new File(['QA'],'qa.png',{type:'image/png'})});await publishFixture(server,'program',program.id);await sessionStore.logout();await sessionStore.loginMock();await api.applyProgram(program.id);
  for(const [path,props,label] of [['ProgramPage',{id:program.id},`첫 수업일: ${first}`],['MyPage',{},`첫 수업: ${first}`],['MainPage',{},`첫 수업: ${first}`]]){
   const {default:Page}=await server.ssrLoadModule(`/src/Pages/${path}/${path}.jsx`);const html=renderToStaticMarkup(createElement(Page,props));assert.ok(html.includes(label),path);assert.ok(html.includes('QA_SESSION_RENDER'));
  }
 }finally{await server.close();}
});
