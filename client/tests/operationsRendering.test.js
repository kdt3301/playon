import { publishFixture } from './helpers/publication.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { koreaToday } from '../src/Utils/programs.js';
test('admin management UI reuses forms; service edits enforce confirmation, images and ownership',async()=>{
 const server=await createServer({root:fileURLToPath(new URL('../',import.meta.url)),server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 try{
  const {sessionStore}=await server.ssrLoadModule('/src/Services/sessionStore.js');sessionStore.getServerSnapshot=sessionStore.getSnapshot;
  const {programStore}=await server.ssrLoadModule('/src/Services/programState.js');programStore.getServerSnapshot=programStore.getSnapshot;
  const api=await server.ssrLoadModule('/src/Services/programApi.js'),facilities=await server.ssrLoadModule('/src/Services/facilityApi.js'),{imageStorage}=await server.ssrLoadModule('/src/Services/imageStorage.js');
  const load=async path=>(await server.ssrLoadModule(path)).default,Admin=await load('/src/Pages/AdminPage/AdminPage.jsx'),Editor=await load('/src/Components/FacilityEditor/FacilityEditor.jsx'),Public=await load('/src/Pages/FacilityPage/FacilityPage.jsx');
  const render=(component,props={})=>renderToStaticMarkup(createElement(component,props));
  await sessionStore.loginMockOperator();assert.equal(render(Admin,{section:'facilities'}).includes('시설 등록</button>'),false);
  const today=koreaToday(),future=koreaToday(new Date(Date.now()+30*86400000)),file=new File(['image'],'test.png',{type:'image/png'}),replacement=new File(['new image'],'replace.png',{type:'image/png'});
  const values={name:'OPERATIONS-QA',centerId:'mock-anyang',sport:'헬스',description:'test',fee:10000,startDate:today,endDate:future,weekdays:[0,1,2,3,4,5,6],startTime:'10:00',endTime:'11:00',capacity:10,applicationStart:`${today}T00:00`,applicationEnd:`${future}T23:59`};
  const p=await api.manageProgram({values,file});await publishFixture(server,'program',p.id);await sessionStore.logout();await sessionStore.loginMock();const enrollment=await api.applyProgram(p.id);await sessionStore.logout();await sessionStore.loginMockAdmin();
  const adminHtml=render(Admin,{section:'programs'});assert.ok(adminHtml.includes('콘텐츠 검색'));assert.ok(adminHtml.includes('OPERATIONS-QA'));assert.ok(adminHtml.includes('모집 중단')||adminHtml.includes('프로그램 관리'));
  await assert.rejects(api.manageProgram({id:p.id,values:{...values,fee:20000}}));
  await assert.rejects(api.manageProgram({id:p.id,values,file:replacement}),/홈페이지 관리자/);await sessionStore.logout();await sessionStore.loginMockOperator();
  const edited=await api.manageProgram({id:p.id,values:{...values,fee:20000},changeAcknowledged:true,file:replacement});await publishFixture(server,'program',edited.id);assert.notEqual(edited.imageId,p.imageId);assert.ok(await imageStorage.get(edited.imageId));assert.ok(programStore.getSnapshot().enrollments.some(row=>row.id===enrollment.id));
  const fv={name:'FACILITY-OPERATIONS-QA',centerId:'mock-anyang',type:'헬스장',description:'test',location:'2층',maxCapacity:10,hourlyFee:10000,weekdays:[0,1,2,3,4,5,6],openTime:'09:00',closeTime:'21:00',slotMinutes:60,rules:'test'};
  const f=await facilities.saveFacility({values:fv,file});await publishFixture(server,'facility',f.id);await sessionStore.logout();await sessionStore.loginMockAdmin();assert.ok(render(Admin,{section:'facilities'}).includes(f.name));assert.equal(render(Admin,{section:'facilities'}).includes('시설 등록</button>'),true);await sessionStore.logout();await sessionStore.loginMockOperator();const form=render(Editor,{facility:f,centers:programStore.getOwnedCenters(sessionStore.getSnapshot().user)});assert.ok(form.includes('facility-managementStatus'));assert.ok(form.includes('facility-maxCapacity'));assert.ok(form.includes('facility-location'));
  const changed=await facilities.saveFacility({id:f.id,values:{...fv,name:'시설 이미지 변경'},file:replacement});await publishFixture(server,'facility',changed.id);assert.equal(changed.id,f.id);assert.notEqual(changed.imageId,f.imageId);assert.ok(await imageStorage.get(changed.imageId));assert.ok(render(Public).includes(`src="${changed.imageUrl}"`));assert.ok(render(Public,{id:f.id}).includes(`src="${changed.imageUrl}"`));
  await facilities.deactivateFacility(f.id);assert.ok(programStore.getFacility(f.id));await publishFixture(server,'facility',f.id,false);assert.ok(await imageStorage.get(changed.imageId));assert.equal(programStore.getFacility(f.id),null);assert.ok(programStore.getOwnedFacilities(sessionStore.getSnapshot().user).some(row=>row.id===f.id));
 }finally{await server.close();}
});
