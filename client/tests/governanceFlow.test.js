import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { koreaToday } from '../src/Utils/programs.js';
test('operator image management and approved publication integrate with supervision without deleting related data',async()=>{
 const server=await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 try{
  const load=p=>server.ssrLoadModule(p),{sessionStore}=await load('/src/Services/sessionStore.js'),{programStore}=await load('/src/Services/programState.js'),{governanceStore}=await load('/src/Services/governanceState.js'),api=await load('/src/Services/governanceApi.js'),programs=await load('/src/Services/programApi.js'),facilities=await load('/src/Services/facilityApi.js'),{imageStorage}=await load('/src/Services/imageStorage.js');
  sessionStore.getServerSnapshot=sessionStore.getSnapshot;programStore.getServerSnapshot=programStore.getSnapshot;governanceStore.getServerSnapshot=governanceStore.getSnapshot;
  await sessionStore.loginMockOperator();const today=koreaToday(),future=koreaToday(new Date(Date.now()+30*86400000)),file=new File(['isolated'],'fixture.png',{type:'image/png'});
  const p=await programs.manageProgram({values:{name:'승인 검수',centerId:'mock-anyang',sport:'헬스',description:'격리 검수',fee:0,startDate:today,endDate:future,weekdays:[0,1,2,3,4,5,6],startTime:'10:00',endTime:'11:00',capacity:3,applicationStart:`${today}T00:00`,applicationEnd:`${future}T23:59`},file});
  assert.equal(programStore.getProgram(p.id),null);const request=await api.requestApproval({kind:'program',id:p.id,public:true,reason:'공개 신청'});await sessionStore.logout();await sessionStore.loginMockAdmin();await api.reviewApproval({id:request.id,status:'APPROVED'});assert.ok(programStore.getProgram(p.id));
  const {default:Admin}=await load('/src/Pages/AdminPage/AdminPage.jsx'),html=renderToStaticMarkup(createElement(Admin,{section:'content'}));assert.equal((html.match(/class="admin-menu"/g)||[]).length,1);for(const word of ['승인 관리','콘텐츠 관리','강제 비활성화'])assert.ok(html.includes(word));for(const word of ['프로그램 등록</button>','시설 등록</button>','신청자 관리</button>','상담 관리</button>'])assert.equal(html.includes(word),false);
  await assert.rejects(facilities.saveFacility({values:{},file}));const facilityHtml=renderToStaticMarkup(createElement(Admin,{section:'facilities'}));assert.ok(facilityHtml.includes('시설 운영 관리'));assert.ok(facilityHtml.includes('시설 등록</button>'));assert.equal(facilityHtml.includes('강제 비활성화'),false);await sessionStore.logout();await sessionStore.loginMockOperator();
  const sanbon=programStore.getSnapshot().facilityCatalog.find(r=>r.id==='mock-facility-sanbon-gym');await assert.rejects(facilities.saveFacility({id:sanbon.id,values:sanbon,file}),/본인 소유/);
  const original=programStore.getSnapshot().facilityCatalog.find(r=>r.centerId==='mock-anyang'),before=programStore.getSnapshot().facilities.map(r=>r.id),saved=await facilities.saveFacility({id:original.id,values:original,file});assert.equal(saved.id,original.id);assert.ok(saved.imageId);assert.equal(programStore.getFacility(saved.id).imageId,saved.imageId);
  const changed=await facilities.saveFacility({id:saved.id,values:saved,file:new File(['replacement'],'replacement.webp',{type:'image/webp'})});assert.notEqual(changed.imageId,saved.imageId);assert.ok(await imageStorage.get(saved.imageId));assert.ok(await imageStorage.get(changed.imageId));assert.deepEqual(programStore.getSnapshot().facilities.map(r=>r.id),before);
  await sessionStore.logout();await sessionStore.loginMockAdmin();await api.moderateContent({kind:'program',id:p.id,restricted:true,reason:'정책 위반'});assert.equal(programStore.getPopular().some(r=>r.id===p.id),false);await sessionStore.logout();await sessionStore.loginMock();await assert.rejects(programs.applyProgram(p.id));
 }finally{await server.close();}
});
