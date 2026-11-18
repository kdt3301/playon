import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionStore } from '../src/Services/sessionStoreCore.js';
import { createCenterApplicationStore } from '../src/Services/centerApplicationStoreCore.js';
import { createNoticeStore } from '../src/Services/noticeStoreCore.js';
import { createMockStorage } from '../src/Services/mockStorage.js';
import { mockMember } from '../src/Data/MockMember.js';
import { mockAdmin,mockAccounts } from '../src/Data/MockAccounts.js';
import { mockCenters } from '../src/Data/MockCenters.js';
import { isAdminSession,roleOf } from '../src/Utils/roles.js';
import { searchMembers,adminStatistics } from '../src/Utils/adminData.js';
import { filterCenters } from '../src/Utils/centerSearch.js';
import { resolveRoute } from '../src/Services/routeUtils.js';
const sessions=options=>createSessionStore({allowMock:true,loadSession:async()=>null,endSession:async()=>{},loadMockMember:async()=>mockMember,loadMockAdmin:async()=>mockAdmin,...options});
function storage(){const map=new Map();return {getItem:key=>map.get(key)||null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)};}
const values={name:'Mock application',representative:'PRIVATE_NAME',contact:'010-0000-0000',address:mockCenters[0].address,description:'PRIVATE_DESCRIPTION',facilities:'PRIVATE_FACILITY',sports:['헬스'],operatingHours:'09:00–20:00',weekdayHours:'09:00–20:00',weekendHours:'10:00–18:00',holidays:'Sunday'};
const image={name:'test.png',type:'image/png',size:100};
test('guest and member cannot enter admin mode; separate admin login and logout change access',async()=>{
 const session=sessions();assert.equal(isAdminSession(session.getSnapshot()),false);
 await session.loginMock();assert.equal(isAdminSession(session.getSnapshot()),false);
 await session.loginMockAdmin();assert.equal(isAdminSession(session.getSnapshot()),true);
 assert.equal(roleOf(mockMember),'USER');assert.equal(roleOf(mockAccounts[1]),'CENTER_OPERATOR');
 await session.logout();assert.equal(isAdminSession(session.getSnapshot()),false);
});
test('production refuses mock admin without loading account data and logout beats pending login',async()=>{
 let loaded=false;
 const prod=sessions({allowMock:false,loadMockAdmin:async()=>{loaded=true;return mockAdmin;}});
 await assert.rejects(prod.loginMockAdmin());assert.equal(loaded,false);
 let finish;const pending=sessions({loadMockAdmin:()=>new Promise(resolve=>{finish=resolve;})});
 const entering=pending.loginMockAdmin();await pending.logout();finish(mockAdmin);await entering;assert.equal(pending.getSnapshot().user,null);
});
test('approval persists across reload without contact, representative, descriptions, blobs or auth information',()=>{
 const disk=storage(),persistence=createMockStorage(disk,'centers');
 const make=()=>createCenterApplicationStore({seedCenters:mockCenters,enabled:true,allowReview:true,persistence,createImage:()=> 'blob:private-file'});
 const store=make();const row=store.submit({user:mockMember,values,image,coordinates:{address:values.address,...{latitude:mockCenters[0].latitude,longitude:mockCenters[0].longitude}}});
 assert.equal(store.getById(row.id),null);store.review(row.id,'APPROVED');
 const raw=disk.getItem('centers');for(const privateValue of ['PRIVATE_NAME','010-0000-0000','PRIVATE_DESCRIPTION','PRIVATE_FACILITY','blob:private-file','password','token'])assert.equal(raw.includes(privateValue),false);
 const restored=make();assert.equal(restored.getById(row.id).name,values.name);
 assert.equal(restored.getMy(mockMember)[0].approvalStatus,'APPROVED');
 assert.equal(filterCenters(restored.getApproved(),values.name,mockCenters[0]).length,1);
 assert.equal(restored.getById(row.id).staticMapImage,null);
 restored.setOperatingStatus(row.id,'SUSPENDED');assert.equal(restored.getById(row.id),null);
 assert.equal(make().getSnapshot().managedCenters.find(item=>item.id===row.id).approvalStatus,'SUSPENDED');
 restored.setOperatingStatus(row.id,'APPROVED');assert.ok(restored.getById(row.id));
});
test('seed center suspension survives reload; reset restores seeds without deleting reservations',()=>{
 const persistence=createMockStorage(storage(),'centers');
 const make=()=>createCenterApplicationStore({seedCenters:mockCenters,enabled:true,allowReview:true,persistence});
 const store=make();store.setOperatingStatus(mockCenters[0].id,'SUSPENDED');assert.equal(store.getApproved().length,7);
 assert.equal(make().getById(mockCenters[0].id),null);
 assert.throws(()=>store.setOperatingStatus(mockCenters[0].id,'SUSPENDED'));
 store.reset();assert.equal(store.getApproved().length,8);assert.equal(make().getApproved().length,8);
});
test('notice writes require admin, public reads work, CRUD and pin ordering survive reload',async()=>{
 const session=sessions(),persistence=createMockStorage(storage(),'notices');
 const authorize=()=>{if(!isAdminSession(session.getSnapshot()))throw new Error('Forbidden');};
 const make=()=>createNoticeStore({enabled:true,authorize,persistence});const notices=make();
 assert.throws(()=>notices.create({title:'test',content:'test'}));
 await session.loginMock();assert.throws(()=>notices.create({title:'test',content:'test'}));
 await session.loginMockAdmin();assert.throws(()=>notices.create({title:' ',content:'test'}));
 const first=notices.create({title:'normal',content:'first'}),pinned=notices.create({title:'pinned',content:'second',pinned:true});
 assert.equal(notices.getSnapshot()[0].id,pinned.id);
 notices.update({id:first.id,title:'edited',content:'updated',pinned:true});assert.equal(notices.get(first.id).content,'updated');
 assert.equal(make().get(first.id).title,'edited');
 await session.logout();assert.equal(notices.getSnapshot().length,2);assert.throws(()=>notices.remove(first.id));
 await session.loginMockAdmin();notices.remove(first.id);assert.equal(notices.get(first.id),null);assert.throws(()=>notices.remove(first.id));
 notices.reset();assert.equal(make().getSnapshot().length,0);
});
test('production and corrupt or blocked storage fail safely',()=>{
 assert.throws(()=>createNoticeStore().create({title:'test',content:'test'}));
 const blocked=createMockStorage({getItem(){throw new Error();},setItem(){throw new Error();}},'test');
 assert.equal(blocked.read(),null);blocked.write({version:1});assert.ok(blocked.getError());
 const corrupt=createMockStorage({getItem:()=>'{broken'},'test');assert.equal(corrupt.read(),null);
});
test('member searches and role filters are composable and dashboard uses actual mock collection counts',()=>{
 assert.equal(searchMembers(mockAccounts,'MEMBER@EXAMPLE.INVALID','USER').length,1);
 assert.equal(searchMembers(mockAccounts,'','ADMIN').length,1);
 assert.equal(searchMembers(mockAccounts,'no match').length,0);
 assert.deepEqual(adminStatistics(mockAccounts,[{approvalStatus:'APPROVED'},{approvalStatus:'SUSPENDED'}],[{approvalStatus:'PENDING'}],[{}]),{members:3,approved:1,pending:1,notices:1});
 for(const section of ['applications','centers','members','notices'])assert.deepEqual(resolveRoute('#/admin/'+section),{page:'admin',section});
});
