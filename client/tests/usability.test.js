import test from 'node:test';
import assert from 'node:assert/strict';
import { createNoticeStore } from '../src/Services/noticeStoreCore.js';
import { createMockStorage } from '../src/Services/mockStorage.js';
import { validateNoticeImage,validateNoticeImageSelection } from '../src/Utils/noticeImages.js';
import { formatKoreanDate,noticeNumber } from '../src/Utils/noticePresentation.js';
import { memberDestination } from '../src/Utils/roles.js';
import { validateCenterApplication } from '../src/Utils/centerApplications.js';
import { focusFirstInvalid } from '../src/Utils/formFeedback.js';
const png={name:'test.png',type:'image/png',size:100};
function disk(){const data=new Map();return{getItem:key=>data.get(key)||null,setItem:(key,value)=>data.set(key,value)};}
const options={enabled:true,authorize:()=>{}};
test('notice display numbers survive editing, pinning, deletion and reload, without reuse',()=>{
 const persistence=createMockStorage(disk(),'notices');const store=createNoticeStore({...options,persistence});
 const first=store.create({title:'first',content:'body',displayNumber:999}),second=store.create({title:'second',content:'body'});
 assert.equal(first.displayNumber,1);assert.equal(second.displayNumber,2);
 store.update({...first,title:'updated',pinned:true,displayNumber:999});assert.equal(store.get(first.id).displayNumber,1);
 store.remove(second.id);
 const restored=createNoticeStore({...options,persistence});assert.equal(restored.get(first.id).displayNumber,1);
 assert.equal(restored.create({title:'third',content:'body'}).displayNumber,3);
});
test('legacy UUID notices migrate to stable numbers and retain author and views',()=>{
 const storage=disk();storage.setItem('notices',JSON.stringify({version:1,rows:[{id:'notice-uuid-new',title:'new',content:'body',createdAt:'2026-11-14T13:37:00Z',author:'기존 작성자',views:12,pinned:true},{id:'notice-uuid-old',title:'old',content:'body',createdAt:'2026-11-13T13:37:00Z'}]}));
 const persistence=createMockStorage(storage,'notices');const store=createNoticeStore({...options,persistence});
 assert.equal(store.get('notice-uuid-old').displayNumber,1);assert.equal(store.get('notice-uuid-new').displayNumber,2);
 assert.equal(store.get('notice-uuid-new').author,'기존 작성자');assert.equal(store.get('notice-uuid-new').views,12);
 store.update({...store.get('notice-uuid-new'),title:'edited'});
 assert.equal(createNoticeStore({...options,persistence}).get('notice-uuid-new').displayNumber,2);
 assert.equal(noticeNumber({id:'secret-uuid'}),'—');
});
test('notice dates have explicit Korean timezone, minute precision and safe missing-value handling',()=>{
 assert.equal(formatKoreanDate('2026-11-14T13:37:00Z'),'2026.11.14 22:37');
 assert.equal(formatKoreanDate('2026-11-14T15:00:00Z'),'2026.11.15 00:00');
 assert.equal(formatKoreanDate('invalid'),'작성일 확인 중');assert.equal(formatKoreanDate(null),'작성일 확인 중');
});
test('notice image type, extension, per-file size and total count are validated before allocation',()=>{
 for(const [name,type] of [['test.jpg','image/jpeg'],['test.jpeg','image/jpeg'],['test.png','image/png'],['test.webp','image/webp']])assert.equal(validateNoticeImage({name,type,size:5*1024*1024}),'');
 for(const file of [{...png,size:5*1024*1024+1},{...png,size:0},{...png,type:'image/svg+xml',name:'test.svg'},{...png,name:'test.exe'}])assert.ok(validateNoticeImage(file));
 assert.ok(validateNoticeImageSelection([png],5));assert.equal(validateNoticeImageSelection([png],4),'');
 let allocations=0;const store=createNoticeStore({...options,createImage:()=>{allocations++;return 'blob:test';}});
 assert.throws(()=>store.create({title:'test',content:'body',images:Array.from({length:6},()=>({file:png}))}));assert.equal(allocations,0);
 assert.throws(()=>store.create({title:'test',content:'body',images:[{file:{...png,size:6*1024*1024}}]}));assert.equal(allocations,0);
});
test('mock images are kept across editing but never serialized, and removed image URLs are released',()=>{
 const storage=disk(),persistence=createMockStorage(storage,'notices'),released=[];let counter=0;
 const store=createNoticeStore({...options,persistence,createImage:()=>`blob:owned-${++counter}`,releaseImage:url=>released.push(url)});
 const row=store.create({title:'images',content:'body',images:[{file:png,alt:'첨부 사진'}]});const first=row.images[0];
 assert.equal(first.alt,'첨부 사진');assert.equal(first.url,'blob:owned-1');
 assert.equal(storage.getItem('notices').includes('blob:'),false);assert.equal(storage.getItem('notices').includes('base64'),false);
 store.update({id:row.id,title:'edited',content:'body',images:[{id:first.id},{file:png}]});assert.equal(store.get(row.id).images[0].id,first.id);
 store.update({id:row.id,title:'edited again',content:'body',images:[{id:first.id}]});assert.deepEqual(released,['blob:owned-2']);
 assert.equal(createNoticeStore({...options,persistence}).get(row.id).images.length,0);
 assert.throws(()=>store.update({id:row.id,title:'bad',content:'body',images:[{id:'another-notice-image'}]}));assert.equal(store.get(row.id).title,'edited again');
 store.remove(row.id);assert.deepEqual(released,['blob:owned-2','blob:owned-1']);
});
test('image allocation failure rolls back new URLs without consuming a notice number',()=>{
 const released=[];let allocations=0;
 const store=createNoticeStore({...options,createImage:()=>{if(++allocations===2)throw new Error('allocation failed');return 'blob:first';},releaseImage:url=>released.push(url)});
 assert.throws(()=>store.create({title:'test',content:'body',images:[{file:png},{file:png}]}));assert.deepEqual(released,['blob:first']);assert.equal(store.getSnapshot().length,0);
 assert.equal(store.create({title:'valid',content:'body'}).displayNumber,1);
});
test('member destinations distinguish ordinary members, operators and administrators',()=>{
 assert.equal(memberDestination({role:'member'}).href,'#/mypage');assert.equal(memberDestination({role:'CENTER_OPERATOR'}).href,'#/operator');assert.equal(memberDestination({role:'ADMIN'}).href,'#/admin');
});
test('center field validation gives named messages and focus follows actual form order',()=>{
 const errors=validateCenterApplication({},null);assert.equal(errors.name,'센터명을 입력해 주세요.');assert.equal(errors.address,'센터 주소를 입력해 주세요.');assert.equal(errors.operatingHours,'운영시간을 입력해 주세요.');
 const actions=[];const input=name=>({name,scrollIntoView:()=>actions.push('scroll:'+name),focus:()=>actions.push('focus:'+name)});
 const message=focusFirstInvalid({querySelectorAll:()=>[input('valid'),input('operatingHours'),input('description')]},{description:'description error',operatingHours:'hours error'});
 assert.equal(message,'hours error');assert.deepEqual(actions,['scroll:operatingHours','focus:operatingHours']);
});
