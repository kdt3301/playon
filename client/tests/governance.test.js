import test from 'node:test';
import assert from 'node:assert/strict';
import { createGovernanceStore } from '../src/Services/governanceStoreCore.js';
import { createMockStorage } from '../src/Services/mockStorage.js';
const operator={id:'owner',role:'CENTER_OPERATOR',isMock:true,displayName:'센터 운영자'},admin={id:'admin',role:'ADMIN',isMock:true,displayName:'홈페이지 관리자'};
function fixture(){
 const bytes=new Map(),storage={getItem:k=>bytes.get(k)??null,setItem:(k,v)=>bytes.set(k,v)};
 let centers=[{id:'c',binding:'seed:c',ownerId:'owner',approvalStatus:'APPROVED',name:'센터'}],resources=[{id:'p',centerId:'c',centerBinding:'seed:c',name:'프로그램',visibility:'PRIVATE',imageId:'retained-image'}];
 const create=()=>createGovernanceStore({enabled:true,persistence:createMockStorage(storage,'governance'),getCenters:()=>centers,getResources:()=>resources,getWarnings:()=>['미래 예약','진행 상담']});
 return{store:create(),create,bytes,storage,resources,setCenters:value=>centers=value};
}
test('approval preserves current visibility until approval; duplicate, foreign, member and repeat review denied',()=>{
 const {store,resources}=fixture();assert.throws(()=>store.request({...operator,role:'USER'},{kind:'program',id:'p',public:true,reason:'요청'}));assert.throws(()=>store.request({...operator,id:'other'},{kind:'program',id:'p',public:true,reason:'요청'}));
 const r=store.request(operator,{kind:'program',id:'p',public:true,reason:'공개 신청'});assert.equal(store.contentPolicy('program',resources[0]).publicVisible,false);assert.throws(()=>store.request(operator,{kind:'program',id:'p',public:true,reason:'중복'}));assert.throws(()=>store.review(operator,r.id,'APPROVED'));
 store.review(admin,r.id,'APPROVED');assert.equal(store.contentPolicy('program',resources[0]).publicVisible,true);assert.throws(()=>store.review(admin,r.id,'APPROVED'));assert.equal(resources[0].imageId,'retained-image');
 const off=store.request(operator,{kind:'program',id:'p',public:false,reason:'비공개'});store.review(admin,off.id,'REJECTED','반려');assert.equal(store.contentPolicy('program',resources[0]).publicVisible,true);
});
test('forced restriction blocks pending approval and operator bypass; center resume does not clear restriction',()=>{
 const {store,resources,setCenters}=fixture(),r=store.request(operator,{kind:'program',id:'p',public:true,reason:'요청'});
 store.force(admin,'program','p',true,'정책 위반');assert.throws(()=>store.review(admin,r.id,'APPROVED'));assert.equal(store.getSnapshot().requests[0].status,'PENDING');assert.throws(()=>store.request(operator,{kind:'program',id:'p',public:true,reason:'우회'}));
 store.centerAction(admin,'c',true,'운영 중지');setCenters([{id:'c',binding:'seed:c',ownerId:'owner',approvalStatus:'SUSPENDED'}]);store.centerAction(admin,'c',false,'운영 재개');assert.equal(store.contentPolicy('program',resources[0]).publicVisible,false);assert.equal(store.contentPolicy('program',resources[0]).restricted,true);
});
test('center deletion can hold/reject; approved deletion is soft policy only and persists with full audit',()=>{
 const f=fixture(),r=f.store.request(operator,{kind:'center',id:'c',reason:'센터 삭제'});assert.equal(f.store.centerPolicy('c').deleted,undefined);assert.equal(f.store.warnings(admin,r).length,2);
 f.store.review(admin,r.id,'HELD','미처리 예약');assert.equal(f.store.requestsFor(operator)[0].reviewReason,'미처리 예약');assert.equal(f.store.requestsFor({...operator,id:'other'}).length,0);
 f.store.review(admin,r.id,'APPROVED');assert.equal(f.store.centerPolicy('c').deleted,true);assert.equal(f.resources.length,1);assert.equal(f.create().centerPolicy('c').deleted,true);assert.equal(f.create().getSnapshot().history.length,2);assert.throws(()=>f.store.centerAction(admin,'c',false,'삭제 취소 우회'));
});
test('failed/stale persistence cannot partially approve or consume a request number',()=>{
 const f=fixture(),stale=f.create(),r=f.store.request(operator,{kind:'program',id:'p',public:true,reason:'요청'});assert.throws(()=>stale.request(operator,{kind:'program',id:'p',public:true,reason:'충돌'}));assert.equal(stale.getSnapshot().requests.length,0);
 const before=f.store.getSnapshot(),write=f.storage.setItem;f.storage.setItem=()=>{throw new Error('quota');};assert.throws(()=>f.store.review(admin,r.id,'APPROVED'));assert.equal(f.store.getSnapshot(),before);assert.equal(f.store.contentPolicy('program',f.resources[0]).publicVisible,false);f.storage.setItem=write;
});
test('member restrictions require administrator and reason and retain audit on release',()=>{
 const {store}=fixture();assert.throws(()=>store.memberAction(operator,'member',true,'사유'));assert.throws(()=>store.memberAction(admin,'member',true,''));assert.throws(()=>store.memberAction(admin,'admin',true,'본인'));
 store.memberAction(admin,'member',true,'제한');assert.equal(store.memberPolicy('member').restricted,true);store.memberAction(admin,'member',false,'해제');assert.equal(store.memberPolicy('member').restricted,false);assert.equal(store.getSnapshot().history.length,2);
});
