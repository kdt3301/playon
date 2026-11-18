import { publishFixture } from './helpers/publication.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { koreaToday } from '../src/Utils/programs.js';
test('consultation UI shares services with member records, operator access and popular enrollment counts',async()=>{
 const server=await createServer({root:fileURLToPath(new URL('../',import.meta.url)),server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 try{
  const {sessionStore}=await server.ssrLoadModule('/src/Services/sessionStore.js');sessionStore.getServerSnapshot=sessionStore.getSnapshot;
  const {programStore}=await server.ssrLoadModule('/src/Services/programState.js');programStore.getServerSnapshot=programStore.getSnapshot;
  const api=await server.ssrLoadModule('/src/Services/programApi.js'),consult=await server.ssrLoadModule('/src/Services/consultationApi.js');
  const load=async path=>(await server.ssrLoadModule(path)).default;
  const Program=await load('/src/Pages/ProgramPage/ProgramPage.jsx'),Main=await load('/src/Pages/MainPage/MainPage.jsx'),My=await load('/src/Pages/MyPage/MyPage.jsx'),Records=await load('/src/Components/Consultations/ConsultationRecords.jsx'),Editor=await load('/src/Components/ProgramEditor/ProgramEditor.jsx'),Modal=await load('/src/Components/Consultations/ConsultationModal.jsx');
  const render=(component,props={})=>renderToStaticMarkup(createElement(component,props));
  await sessionStore.loginMockOperator();const today=koreaToday(),future=koreaToday(new Date(Date.now()+30*86400000));
  const program=await api.manageProgram({values:{name:'CONSULTATION-RENDER',centerId:'mock-anyang',sport:'헬스',description:'test',fee:10000,startDate:today,endDate:future,weekdays:[0,1,2,3,4,5,6],startTime:'10:00',endTime:'11:00',capacity:2,applicationStart:`${today}T00:00`,applicationEnd:`${future}T23:59`,applicationType:'consultation'},file:new File(['test'],'test.png',{type:'image/png'})});await publishFixture(server,'program',program.id);
  assert.ok(render(Editor,{program,centers:programStore.getOwnedCenters(sessionStore.getSnapshot().user)}).includes('value="consultation" selected=""'));
  await sessionStore.logout();assert.ok(render(Program,{id:program.id}).includes('로그인 후 신청'));assert.equal(render(Records).includes('010-0000-0000'),false);
  await assert.rejects(consult.requestConsultation({programId:program.id,values:{}}));
  await sessionStore.loginMock();assert.ok(render(Program,{id:program.id}).includes('>상담 신청</button>'));
  const modal=render(Modal,{program,user:sessionStore.getSnapshot().user});assert.ok(modal.includes('개인정보 수집·이용'));assert.equal(/name="consent"[^>]*checked/.test(modal),false);
  const row=await consult.requestConsultation({programId:program.id,values:{contact:'010-0000-0000',consultationMethod:'방문 상담',consent:true,message:'PRIVATE-MESSAGE-QA'}});
  assert.ok(render(My).includes('상담 접수'));assert.ok(render(Program,{id:program.id}).includes('상담 진행 중'));assert.equal(render(Main).includes('PRIVATE-MESSAGE-QA'),false);
  await sessionStore.logout();await sessionStore.loginMockOperator();assert.ok(render(Records,{operator:true}).includes('상담 완료'));await consult.updateConsultation({id:row.id,status:'상담 완료',memo:'OWNER-ONLY-MEMO'});
  await sessionStore.logout();await sessionStore.loginMock();assert.ok(render(My).includes('수강 확정 동의'));assert.equal(render(My).includes('OWNER-ONLY-MEMO'),false);
  await consult.confirmConsultation(row.id);assert.ok(render(My).includes('수강 확정'));assert.equal((await api.getPopularPrograms())[0].applicantCount,1);assert.ok(render(Main).includes('신청 1 / 정원 2'));
 }finally{await server.close();}
});
