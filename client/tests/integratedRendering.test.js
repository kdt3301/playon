import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
test('guest guide contains steps, states and native accessible FAQ; administrator consultation menu is absent and inactive facility can activate',async()=>{
 const server=await createServer({root:fileURLToPath(new URL('../',import.meta.url)),server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 try{
  const load=async path=>(await server.ssrLoadModule(path)).default,render=(component,props={})=>renderToStaticMarkup(createElement(component,props));
  const Service=await load('/src/Pages/ServicePage/ServicePage.jsx'),Admin=await load('/src/Pages/AdminPage/AdminPage.jsx');const guide=render(Service,{service:'guide'});for(const text of ['이용 안내','회원가입 및 로그인','센터 찾기','수강신청','상담신청','시설대관','센터 일정','마이페이지','변경 및 취소','자주 묻는 질문'])assert.ok(guide.includes(text));assert.ok(guide.includes('<details>'));assert.ok(guide.includes('<summary>'));assert.ok(guide.includes('결제·환불은 진행되지 않습니다.'));
  const {sessionStore}=await server.ssrLoadModule('/src/Services/sessionStore.js');sessionStore.getServerSnapshot=sessionStore.getSnapshot;const {programStore}=await server.ssrLoadModule('/src/Services/programState.js');programStore.getServerSnapshot=programStore.getSnapshot;await sessionStore.loginMockAdmin();
  assert.equal(render(Admin,{section:'programs'}).includes('>상담 관리</button>'),false);const f=programStore.getOwnedFacilities(sessionStore.getSnapshot().user)[0];programStore.setFacilityStatus(sessionStore.getSnapshot().user,f.id,'INACTIVE');assert.ok(render(Admin,{section:'facilities'}).includes('>활성화</button>'));
 }finally{await server.close();}
});
