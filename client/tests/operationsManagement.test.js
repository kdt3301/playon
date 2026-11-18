import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionStore } from '../src/Services/sessionStoreCore.js';
import { createMockSessionPersistence } from '../src/Services/mockSessionPersistence.js';
import { createProgramStore } from '../src/Services/programStoreCore.js';
import { createMockStorage } from '../src/Services/mockStorage.js';
const member={id:'member',role:'USER',isMock:true},owner={id:'owner',role:'CENTER_OPERATOR',isMock:true},admin={id:'admin',role:'ADMIN',isMock:true};
test('DEV selected canonical role survives store recreation/refresh, logout clears it and production ignores it',async()=>{
 const map=new Map(),storage={getItem:key=>map.get(key)||null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)},mockPersistence=createMockSessionPersistence(storage);
 let serverCalls=0;const create=(allowMock=true)=>createSessionStore({allowMock,mockPersistence,loadSession:async()=>{serverCalls++;return null;},endSession:async()=>{},loadMockMember:async()=>member,loadMockAdmin:async()=>admin,loadMockOperator:async()=>owner});
 for(const login of ['loginMock','loginMockAdmin','loginMockOperator']){const first=create();await first[login]();const recreated=create();await recreated.refresh();assert.equal(recreated.getSnapshot().user,first.getSnapshot().user);await recreated.refresh();assert.equal(recreated.getSnapshot().source,'mock');await recreated.logout();const loggedOut=create();await loggedOut.refresh();assert.equal(loggedOut.getSnapshot().user,null);}
 assert.ok(serverCalls>0);mockPersistence.write('ADMIN');const prod=create(false);await prod.refresh();assert.equal(prod.getSnapshot().user,null);await assert.rejects(prod.loginMockAdmin());
 assert.ok([...map.values()].every(value=>['USER','ADMIN','CENTER_OPERATOR'].includes(value)));assert.equal(createMockSessionPersistence({getItem:()=>null}).read(),null);
});
const values={name:'테스트 프로그램',centerId:'c',sport:'헬스',description:'test',fee:1000,startDate:'2026-12-01',endDate:'2027-01-31',weekdays:[0,1,2,3,4,5,6],startTime:'10:00',endTime:'11:00',capacity:10,applicationStart:'2026-11-01T00:00',applicationEnd:'2026-12-31T23:59'};
const facilityValues={name:'테스트 시설',centerId:'c',type:'체육관',description:'test',location:'테스트 2층',maxCapacity:10,hourlyFee:1000,weekdays:[0,1,2,3,4,5,6],openTime:'09:00',closeTime:'21:00',slotMinutes:60,rules:'test'};
const file=new File(['test'],'test.png',{type:'image/png'});
function fixture(){const centers=[{id:'c',name:'테스트 센터',binding:'b',ownerId:'owner',approvalStatus:'APPROVED',sports:['헬스']},{id:'other',name:'타 센터',binding:'other-b',ownerId:'outsider',approvalStatus:'APPROVED',sports:['헬스']}],map=new Map(),create=()=>createProgramStore({enabled:true,now:()=>new Date('2026-11-17T00:00:00Z'),getCenters:()=>centers,persistence:createMockStorage({getItem:key=>map.get(key)||null,setItem:(key,value)=>map.set(key,value)},'qa')});return{store:create(),create,centers};}
test('operator fixes recruitment date without replacing image; admin edits all approved centers and records actor without changing ownership',()=>{
 const {store,centers}=fixture(),row=store.save(owner,values,file,null,'replace','original-image'),enrollment=store.apply(member,row.id);
 const dateFixed=store.save(owner,{...values,applicationStart:'2026-10-01T00:00'},null,row.id,'keep',null,{enforceConfirmation:true});assert.equal(dateFixed.applicationStart,'2026-10-01T00:00');assert.equal(dateFixed.imageId,'original-image');
 assert.throws(()=>store.save(owner,{...values,fee:2000},null,row.id,'keep',null,{enforceConfirmation:true}));
 const edited=store.save(admin,{...values,fee:2000},null,row.id,'keep',null,{enforceConfirmation:true,changeAcknowledged:true});assert.equal(edited.lastEditedBy,admin.id);assert.equal(edited.lastEditedRole,'ADMIN');assert.ok(edited.changeHistory.length);assert.equal(centers[0].ownerId,'owner');
 assert.throws(()=>store.save(admin,{...values,capacity:0},null,row.id));assert.equal(store.getMyDashboard(member).enrollments[0].id,enrollment.id);
 const other=store.save(admin,{...values,centerId:'other'},file);assert.throws(()=>store.save(owner,{...values,centerId:'other'},null,other.id));assert.equal(store.getOwnedPrograms(admin).length,2);
 store.setProgramStatus(owner,row.id,'PAUSED');assert.equal(store.getProgram(row.id).canApply,false);store.setProgramStatus(admin,row.id,'INACTIVE');assert.equal(store.getProgram(row.id),null);assert.equal(store.getSnapshot().programs.find(item=>item.id===row.id).imageId,'original-image');assert.equal(store.getMyDashboard(member).enrollments[0].id,enrollment.id);
});
test('admin/operator facility changes preserve booking number and image; conflicts and cross-owner writes are refused',()=>{
 const {store,create,centers}=fixture(),resource=store.saveFacility(admin,facilityValues,file,null,'replace','facility-image');assert.equal(resource.location,'테스트 2층');assert.equal(resource.maxCapacity,10);assert.equal(centers[0].ownerId,'owner');
 const booking=store.reserveFacility(member,resource.id,{date:'2026-12-01',startTime:'10:00',endTime:'11:00'});
 assert.throws(()=>store.saveFacility(owner,{...facilityValues,openTime:'12:00'},null,resource.id));
 const updated=store.saveFacility(owner,{...facilityValues,name:'시설 수정'},null,resource.id);assert.equal(updated.imageId,'facility-image');assert.equal(store.getSchedule('c','2026-12-01','facility')[0].title,'시설 수정');
 const other=store.saveFacility(admin,{...facilityValues,centerId:'other'},file);assert.throws(()=>store.saveFacility(owner,{...facilityValues,centerId:'other'},null,other.id));
 store.setFacilityStatus(admin,resource.id,'PAUSED');assert.deepEqual(store.getFacilitySlots(resource.id,'2026-12-01'),[]);assert.throws(()=>store.reserveFacility(member,resource.id,{date:'2026-12-01',startTime:'12:00',endTime:'13:00'}));
 store.setFacilityStatus(owner,resource.id,'INACTIVE');assert.equal(store.getFacility(resource.id),null);assert.equal(store.getSnapshot().facilityCatalog.find(row=>row.id===resource.id).imageId,'facility-image');const restored=create();assert.equal(restored.getMyDashboard(member).facilities[0].displayNumber,booking.displayNumber);assert.equal(restored.getMyDashboard(member).facilities[0].id,booking.id);assert.equal(restored.getOwnedFacilities(admin).length,2);
});
