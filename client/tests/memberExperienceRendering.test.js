import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
test('member UI exposes readable numbers and profile fields, clean account labels, and retains local profile across re-login',async()=>{
 const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),bytes=new Map();Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>bytes.get(k)??null,setItem:(k,v)=>bytes.set(k,v)}});
 const server=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 try{
  const load=p=>server.ssrLoadModule(p),{sessionStore}=await load('/src/Services/sessionStore.js'),state=await load('/src/Services/programState.js');sessionStore.getServerSnapshot=sessionStore.getSnapshot;state.programStore.getServerSnapshot=state.programStore.getSnapshot;
  const My=(await load('/src/Pages/MyPage/MyPage.jsx')).default,Control=(await load('/src/Components/MockLoginControl.jsx')).default,Reservations=(await load('/src/Pages/ReservationPage/ReservationPage.jsx')).default,render=(C,props={})=>renderToStaticMarkup(createElement(C,props)),text=html=>html.replace(/<[^>]*>/g,'');
  const labels=text(render(Control));for(const label of ['일반 회원으로 시작','홈페이지 관리자로 시작','센터 운영자로 시작'])assert.ok(labels.includes(label));assert.equal(labels.includes('개발용'),false);
  await sessionStore.loginMock();assert.ok(text(render(My)).includes('일반회원님'));const profile=text(render(My,{profileOnly:true}));assert.ok(profile.includes('전화번호미등록'));assert.ok(profile.includes('회원정보 수정'));
  const members=render(My),list=render(Reservations),visible=text(members+list);for(const word of ['개발용','예시 데이터','기존 예시','이전 예약','Mock','시뮬레이션','enrollment-','facility-reservation-','dev-course-'])assert.equal(visible.includes(word),false,word);assert.ok(members.includes('my-management-cell'));assert.ok(visible.includes('C-20261103-0001'));assert.ok(visible.includes('F-L-0001'));assert.ok(members.includes('#/reservations/C-20261103-0001'));
  const api=await load('/src/Services/memberProfileApi.js');await api.updateMemberProfile({displayName:'프로필 변경',email:'profile@example.invalid',phone:'010-0000-0000'});assert.ok(text(render(My)).includes('프로필 변경님'));await sessionStore.logout();await sessionStore.loginMock();assert.ok(text(render(My,{profileOnly:true})).includes('profile@example.invalid'));
  await sessionStore.logout();await sessionStore.loginMockAdmin();await assert.rejects(api.updateMemberProfile({displayName:'forbidden',email:'x@example.invalid',phone:'010-0000-0000'}));
 }finally{await server.close();if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor);else delete globalThis.localStorage;}
});
