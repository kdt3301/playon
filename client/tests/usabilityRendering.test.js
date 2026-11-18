import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { formatKoreanDate } from '../src/Utils/noticePresentation.js';
test('notice pages render readable metadata and images; upload UI and member icon respect access state',async()=>{
 const server=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 try {
  const {sessionStore}=await server.ssrLoadModule('/src/Services/sessionStore.js');
  const notices=await server.ssrLoadModule('/src/Services/noticeApi.js');
  const {default:NoticePage}=await server.ssrLoadModule('/src/Pages/NoticePage/NoticePage.jsx');
  const {default:NoticeWritePage}=await server.ssrLoadModule('/src/Pages/NoticePage/NoticeWritePage.jsx');
  const {default:MemberMenu}=await server.ssrLoadModule('/src/Components/MemberMenu.jsx');
  sessionStore.getServerSnapshot=sessionStore.getSnapshot;
  notices.noticeStore.getServerSnapshot=notices.noticeStore.getSnapshot;
  const render=(component,props={})=>renderToStaticMarkup(createElement(component,props));
  assert.equal(render(MemberMenu,{user:null}).includes('member-page-icon'),false);
  assert.equal(render(NoticeWritePage).includes('id="notice-images"'),false);
  for(const [role,href] of [['USER','#/mypage'],['CENTER_OPERATOR','#/operator'],['ADMIN','#/admin']]) {
   const html=render(MemberMenu,{user:{role,displayName:'Visible name'},logout:async()=>{}});
   assert.ok(html.includes(`class="member-page-icon" href="${href}"`));assert.ok(html.includes('title='));assert.ok(html.includes('Visible name'));
  }
  await sessionStore.loginMock();assert.equal(render(NoticeWritePage).includes('id="notice-images"'),false);
  await sessionStore.logout();await sessionStore.loginMockAdmin();
  const file=new File([new Uint8Array(100)],'test.png',{type:'image/png'});
  const row=await notices.createNotice({title:'Readable notice',content:'Plain body',images:[{file,alt:'첨부 사진 설명'}]});
  const editing=render(NoticeWritePage,{id:row.id});assert.ok(editing.includes('id="notice-images"'));assert.ok(editing.includes('notice-image-previews'));assert.ok(editing.includes(row.images[0].url));
  await sessionStore.logout();
  const detail=render(NoticePage,{id:row.id}),visible=detail.replace(/<[^>]*>/g,'');
  assert.ok(visible.includes('번호 1'));assert.ok(visible.includes(formatKoreanDate(row.createdAt)));assert.equal(visible.includes(row.id),false);assert.equal(visible.includes(row.createdAt),false);
  assert.ok(detail.includes('class="notice-attachments"'));assert.ok(detail.includes('alt="첨부 사진 설명"'));
  const list=render(NoticePage);assert.ok(list.includes('<td>1</td>'));assert.equal(list.replace(/<[^>]*>/g,'').includes(row.id),false);
  assert.ok(detail.indexOf('class="portal-main"')<detail.indexOf('class="portal-footer"'));
  await sessionStore.loginMockAdmin();notices.noticeStore.reset();
 }finally{await server.close();}
});
