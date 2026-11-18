import test from 'node:test';
import assert from 'node:assert/strict';
import { createImageStorage,createIndexedImageRepository } from '../src/Services/imageStorageCore.js';
import { createProgramStore } from '../src/Services/programStoreCore.js';
import { createMockStorage } from '../src/Services/mockStorage.js';
import { createLoginNavigation } from '../src/Services/loginNavigation.js';
function durableRepository(){const map=new Map();return{put:async row=>map.set(row.id,structuredClone(row)),get:async id=>map.get(id),remove:async id=>map.delete(id),map};}
function fakeIndexedFactory(){
 const records=new Map();let opened=false;
 const database={objectStoreNames:{contains:()=>opened},createObjectStore(){opened=true;},close(){},transaction(){const tx={};const store={put(row){return request(()=>{records.set(row.id,structuredClone(row));return row.id;});},get(id){return request(()=>records.get(id));},delete(id){return request(()=>records.delete(id));}};function request(action){const req={};queueMicrotask(()=>{req.result=action();req.onsuccess?.();queueMicrotask(()=>tx.oncomplete?.());});return req;}tx.objectStore=()=>store;return tx;}};
 return{open(){const request={};queueMicrotask(()=>{request.result=database;if(!opened)request.onupgradeneeded?.();request.onsuccess?.();});return request;}};
}
test('IndexedDB adapter stores and retrieves Blob records using completed transactions',async()=>{
 const repository=createIndexedImageRepository(fakeIndexedFactory());const blob=new Blob(['image-bytes'],{type:'image/png'});await repository.put({id:'image-id',blob});const saved=await repository.get('image-id');assert.equal(await saved.blob.text(),'image-bytes');await repository.remove('image-id');assert.equal(await repository.get('image-id'),undefined);
});
test('Blob and metadata survive separate image/store instances without serializing binary or old Blob URLs',async()=>{
 const repository=durableRepository(),meta=new Map(),persistence=createMockStorage({getItem:key=>meta.get(key)||null,setItem:(key,value)=>meta.set(key,value)},'programs');
 const imagesA=createImageStorage({enabled:true,repository,createUrl:()=> 'blob:page-a',revokeUrl:()=>{}}),imagesB=createImageStorage({enabled:true,repository,createUrl:()=> 'blob:page-b',revokeUrl:()=>{}});
 const center={id:'c',binding:'binding',ownerId:'owner',name:'가상 센터',approvalStatus:'APPROVED',sports:['헬스']},owner={id:'owner',role:'CENTER_OPERATOR',isMock:true};
 const make=images=>createProgramStore({enabled:true,getCenters:()=>[center],persistence,createImage:blob=>images.createUrl(blob),releaseImage:url=>images.releaseUrl(url)});
 const file=new File(['persistent-image'],'test.png',{type:'image/png'}),imageId=await imagesA.put(file),storeA=make(imagesA);
 const values={name:'이미지 프로그램',centerId:'c',sport:'헬스',description:'test',fee:0,startDate:'2026-11-20',endDate:'2026-12-20',weekdays:[1],startTime:'10:00',endTime:'11:00',capacity:2,applicationStart:'2026-11-01T00:00',applicationEnd:'2026-11-19T23:59'};
 const program=storeA.save(owner,values,file,null,'replace',imageId);assert.equal(program.imageUrl,'blob:page-a');assert.ok(meta.get('programs').includes(imageId));assert.equal(meta.get('programs').includes('blob:page-a'),false);assert.equal(meta.get('programs').includes('persistent-image'),false);
 const storeB=make(imagesB),restored=storeB.getSnapshot().programs[0];assert.equal(restored.imageId,imageId);assert.equal(restored.imageUrl,null);
 const blob=await imagesB.get(imageId);assert.equal(await blob.text(),'persistent-image');storeB.attachImage('program',program.id,imageId,imagesB.createUrl(blob));assert.equal(storeB.getSnapshot().programs[0].imageUrl,'blob:page-b');
 await imagesB.remove(imageId);assert.equal(await imagesB.get(imageId),null);
});
test('storage failures and production mode do not claim durable image success',async()=>{
 const failure=createImageStorage({enabled:true,repository:{put:async()=>{throw new Error('quota exceeded');}}});await assert.rejects(failure.put(new Blob(['test'])));assert.ok(failure.getWarning());
 const memory=createImageStorage({enabled:true});const id=await memory.put(new Blob(['test']));assert.equal(memory.persistent,false);assert.ok(memory.getWarning());assert.ok(await memory.get(id));
 let calls=0;const disabled=createImageStorage({enabled:false,repository:{put:async()=>calls++}});await assert.rejects(disabled.put(new Blob(['test'])));assert.equal(calls,0);
});
test('shared image URLs are released once and stale image hydration cannot replace a newer resource image',()=>{
 const revoked=[],images=createImageStorage({enabled:true,createUrl:()=> 'blob:shared',revokeUrl:url=>revoked.push(url)});images.createUrl(new Blob(['test']));images.releaseUrl('blob:shared');images.releaseUrl('blob:shared');images.releaseAll();assert.deepEqual(revoked,['blob:shared']);
 const released=[],store=createProgramStore({enabled:true,releaseImage:url=>released.push(url)});assert.equal(store.attachImage('program','missing','old-image','blob:stale'),false);assert.deepEqual(released,['blob:stale']);
});
test('all roles default to main after login; allowed explicit returns take priority once',()=>{
 for(const role of ['USER','CENTER_OPERATOR','ADMIN'])assert.equal(createLoginNavigation().consume({role}),'#/main');
 const navigation=createLoginNavigation();assert.equal(navigation.remember('#/mypage/profile'),true);assert.equal(navigation.consume({role:'USER'}),'#/mypage/profile');assert.equal(navigation.consume({role:'USER'}),'#/main');
 navigation.remember('#/admin/applications');assert.equal(navigation.consume({role:'USER'}),'#/main');navigation.remember('#/admin');assert.equal(navigation.consume({role:'ADMIN'}),'#/admin');
 navigation.remember('#/facilities/facility-123');assert.equal(navigation.consume({role:'USER'}),'#/facilities/facility-123');
});
test('login returns reject external or malformed destinations and recover intent from session storage',()=>{
 const values=new Map(),storage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
 const navigation=createLoginNavigation(storage);for(const destination of ['https://example.com','#//example.com','#/login?return=https://example.com','#/admin/unknown'])assert.equal(navigation.remember(destination),false);
 navigation.remember('#/operator');assert.equal(createLoginNavigation(storage).consume({role:'CENTER_OPERATOR'}),'#/operator');assert.equal(values.size,0);
 storage.setItem('playon.loginReturn','https://example.com');assert.equal(createLoginNavigation(storage).consume({role:'ADMIN'}),'#/main');
});
