import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { koreaToday } from '../src/Utils/programs.js';
test('administrator facilities support creation, image edit, booking blocks and immediate visibility without self approval',async()=>{
 const server=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 try{
  const load=p=>server.ssrLoadModule(p),{sessionStore}=await load('/src/Services/sessionStore.js'),{programStore}=await load('/src/Services/programState.js'),{governanceStore}=await load('/src/Services/governanceState.js'),api=await load('/src/Services/facilityApi.js');
  sessionStore.getServerSnapshot=sessionStore.getSnapshot;programStore.getServerSnapshot=programStore.getSnapshot;governanceStore.getServerSnapshot=governanceStore.getSnapshot;
  await sessionStore.loginMockAdmin();
  const values={name:'관리자 시설 검수',centerId:'mock-uiwang',type:'체육관',description:'격리 테스트',location:'1층',maxCapacity:10,hourlyFee:10000,weekdays:[0,1,2,3,4,5,6],openTime:'09:00',closeTime:'21:00',slotMinutes:60,rules:'테스트'};
  const file=new File(['test image'],'test.png',{type:'image/png'}),facility=await api.saveFacility({values,file});assert.equal(facility.publicVisible,true);assert.ok(programStore.getFacility(facility.id));
  let date,slot;for(let n=1;n<=30&&!slot;n++){date=koreaToday(new Date(Date.now()+n*86400000));slot=(await api.getFacilitySlots({facilityId:facility.id,date})).find(r=>r.available);}
  assert.ok(slot);const draft={date,startTime:slot.startTime,endTime:slot.endTime},blocked=await api.blockFacility({id:facility.id,draft});assert.ok((await api.getOwnedFacilityBlocks(facility.id)).some(r=>r.id===blocked.id));
  await sessionStore.logout();await sessionStore.loginMock();await assert.rejects(api.reserveFacility({id:facility.id,draft}));
  await sessionStore.logout();await sessionStore.loginMockAdmin();await api.unblockFacility({id:facility.id,blockId:blocked.id});
  await sessionStore.logout();await sessionStore.loginMock();const booking=await api.reserveFacility({id:facility.id,draft});
  await sessionStore.logout();await sessionStore.loginMockAdmin();const edited=await api.saveFacility({id:facility.id,values:{...values,name:'시설 수정 확인'},file:new File(['replacement'],'new.webp',{type:'image/webp'})});assert.equal(edited.id,facility.id);assert.notEqual(edited.imageId,facility.imageId);assert.equal(programStore.getFacility(facility.id).imageId,edited.imageId);
  assert.equal((await api.getOwnedFacilityReservations(facility.id)).find(r=>r.id===booking.id).displayNumber,booking.displayNumber);
  const count=governanceStore.getSnapshot().requests.length;await api.deactivateFacility(facility.id);assert.equal(programStore.getFacility(facility.id),null);assert.equal(governanceStore.getSnapshot().requests.length,count);await api.activateFacility(facility.id);assert.ok(programStore.getFacility(facility.id));assert.equal(governanceStore.contentPolicy('facility',edited).restricted,false);assert.equal(programStore.getSnapshot().facilities.find(r=>r.id===booking.id).status,booking.status);
  const {default:Admin}=await load('/src/Pages/AdminPage/AdminPage.jsx'),facilityHtml=renderToStaticMarkup(createElement(Admin,{section:'facilities'}));for(const label of ['시설 운영 관리','시설 등록','예약·차단 현황','비활성화'])assert.ok(facilityHtml.includes(label));assert.equal(facilityHtml.includes('강제 비활성화'),false);
  const {default:Intro}=await load('/src/Pages/CenterIntroPage/CenterIntroPage.jsx'),intro=renderToStaticMarkup(createElement(Intro));assert.equal((intro.match(/role="tab"/g)||[]).length,3);assert.equal(intro.includes('intro-tab-guide'),false);assert.ok(intro.includes('intro-tab-location'));
 }finally{await server.close();}
});
