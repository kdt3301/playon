import { publishFixture } from './helpers/publication.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { Buffer } from 'node:buffer';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { koreaToday } from '../src/Utils/programs.js';

// In-memory browser adapters: these tests never access a real browser profile.
function isolatedBrowser() {
 const metadata=new Map(),records=new Map();let opened=false,failRead=false,failWrite=false;
 const db={objectStoreNames:{contains:()=>opened},createObjectStore(){opened=true;},close(){},transaction(){
  const tx={};
  function request(action){const req={};queueMicrotask(()=>{try{req.result=action();req.onsuccess?.();queueMicrotask(()=>tx.oncomplete?.());}catch{tx.onerror?.();}});return req;}
  tx.objectStore=()=>({put:row=>request(()=>{if(failWrite)throw new Error('write failure');records.set(row.id,structuredClone(row));return row.id;}),get:id=>request(()=>{if(failRead)throw new Error('read failure');return records.get(id);}),delete:id=>request(()=>records.delete(id))});return tx;
 }};
 return {metadata,records,storage:{getItem:key=>metadata.get(key)??null,setItem:(key,value)=>metadata.set(key,value),removeItem:key=>metadata.delete(key)},factory:{open(){const req={};queueMicrotask(()=>{req.result=db;if(!opened)req.onupgradeneeded?.();req.onsuccess?.();});return req;}},failRead:value=>{failRead=value;},failWrite:value=>{failWrite=value;}};
}

test('program image lifecycle across registration, three views and page restoration',async t=>{
 const browser=isolatedBrowser(),originals=new Map(['localStorage','indexedDB'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)])),servers=[];
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:browser.storage});
 Object.defineProperty(globalThis,'indexedDB',{configurable:true,value:browser.factory});
 async function page(){
  const server=await createServer({root:fileURLToPath(new URL('../',import.meta.url)),server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});servers.push(server);
  const {sessionStore}=await server.ssrLoadModule('/src/Services/sessionStore.js');sessionStore.getServerSnapshot=sessionStore.getSnapshot;
  const state=await server.ssrLoadModule('/src/Services/programState.js');await state.imageReady;state.programStore.getServerSnapshot=state.programStore.getSnapshot;
  const api=await server.ssrLoadModule('/src/Services/programApi.js');
  const {imageStorage}=await server.ssrLoadModule('/src/Services/imageStorage.js');
  const {default:ProgramPage}=await server.ssrLoadModule('/src/Pages/ProgramPage/ProgramPage.jsx');
  const {default:MainPage}=await server.ssrLoadModule('/src/Pages/MainPage/MainPage.jsx');
  const render=(component,props={})=>renderToStaticMarkup(createElement(component,props));
  return {server,api,...state,imageStorage,sessionStore,views:id=>[render(ProgramPage),render(ProgramPage,{id}),render(MainPage)]};
 }
 const key='playon.dev.programsAndReservations.v1',today=koreaToday(),future=koreaToday(new Date(Date.now()+30*86400000));
 const values={name:'IMAGE-QA-TEST',centerId:'mock-anyang',sport:'헬스',description:'Isolated image test',fee:0,startDate:today,endDate:future,weekdays:[0,1,2,3,4,5,6],startTime:'10:00',endTime:'11:00',capacity:3,applicationStart:`${today}T00:00`,applicationEnd:`${future}T23:59`};
 // Valid tiny PNG; no user files or existing storage are used.
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl9sAAAAASUVORK5CYII=','base64');
 const file=name=>new File([png],name,{type:'image/png'});
 try{
  let current=await page(),program;
  await current.sessionStore.loginMockOperator();
  await t.test('save Blob successfully and connect its ID to the program',async()=>{
   program=await current.api.manageProgram({values,file:file('first.png')});await publishFixture(current.server,'program',program.id);
   assert.ok(program.imageId);assert.ok(program.imageUrl.startsWith('blob:'));
   assert.deepEqual(Buffer.from(await browser.records.get(program.imageId).blob.arrayBuffer()),png);
   const persisted=JSON.parse(browser.metadata.get(key)).programs.find(row=>row.id===program.id);
   assert.equal(persisted.imageId,program.imageId);assert.equal(persisted.imageUrl,null);
  });
  await t.test('list, detail and popular cards use the same registered image',async()=>{
   for(const html of current.views(program.id))assert.ok(html.includes(`src="${program.imageUrl}"`));
   assert.equal((await current.api.getProgram({id:program.id})).imageId,program.imageId);
   assert.equal((await current.api.getPopularPrograms())[0].imageUrl,program.imageUrl);
  });
  await t.test('reload restores Blob into a new shared URL without changing metadata',async()=>{
   const before=browser.metadata.get(key),oldUrl=program.imageUrl;current.imageStorage.releaseAll();current=await page();
   program=await current.api.getProgram({id:program.id});assert.notEqual(program.imageUrl,oldUrl);assert.ok(program.imageUrl.startsWith('blob:'));
   assert.equal(browser.metadata.get(key),before);for(const html of current.views(program.id))assert.ok(html.includes(`src="${program.imageUrl}"`));
  });
  await t.test('replacement preserves program ID and updates all three views',async()=>{
   await current.sessionStore.loginMockOperator();const old=program;
   program=await current.api.manageProgram({id:old.id,values,file:file('replacement.png'),imageAction:'replace'});
   assert.equal(program.id,old.id);assert.notEqual(program.imageId,old.imageId);assert.equal(browser.records.has(old.imageId),true);
   for(const html of current.views(program.id)){assert.ok(html.includes(`src="${program.imageUrl}"`));assert.equal(html.includes(`src="${old.imageUrl}"`),false);}
  });
  await t.test('different programs keep independent image references',async()=>{
   const second=await current.api.manageProgram({values:{...values,name:'SECOND-IMAGE-QA'},file:file('second.png')});await publishFixture(current.server,'program',second.id);
   assert.notEqual(second.imageId,program.imageId);assert.equal((await current.api.getProgram({id:program.id})).imageId,program.imageId);
   assert.ok(browser.records.has(second.imageId));assert.ok(browser.records.has(program.imageId));
  });
  await t.test('failed image save preserves the previous metadata and Blob',async()=>{
   const before=browser.metadata.get(key);browser.failWrite(true);
   await assert.rejects(current.api.manageProgram({id:program.id,values,file:file('failed.png'),imageAction:'replace'}));browser.failWrite(false);
   assert.equal(browser.metadata.get(key),before);assert.ok(browser.records.has(program.imageId));
  });
  await t.test('image read failure preserves programs and renders fallback instead of crashing',async()=>{
   browser.failRead(true);current=await page();
   assert.equal((await current.api.getProgram({id:program.id})).imageUrl,null);assert.ok(current.programStore.getSnapshot().storageError);
   for(const html of current.views(program.id))assert.equal(html.includes('src="blob:'),false);
   assert.ok(current.views(program.id)[1].includes('프로그램 이미지 준비 중'));browser.failRead(false);
  });
  await t.test('legacy filename-only and absent Blob data remain readable without invented photos',async()=>{
   const saved=JSON.parse(browser.metadata.get(key));delete saved.programs[0].imageId;saved.programs[0].imageName='legacy-file.png';
   browser.records.clear();browser.metadata.set(key,JSON.stringify(saved));current=await page();
   const legacy=await current.api.getProgram({id:program.id});assert.equal(legacy.imageName,'legacy-file.png');assert.equal(legacy.imageUrl,null);
   assert.ok(current.views(program.id)[0].includes('프로그램 이미지 준비 중'));assert.ok(current.views(program.id)[1].includes('프로그램 이미지 준비 중'));
   for(const row of await current.api.getPrograms())assert.equal(row.imageUrl,null);
  });
 }finally{
  for(const server of servers)await server.close();
  for(const [key,descriptor] of originals){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}
 }
});
