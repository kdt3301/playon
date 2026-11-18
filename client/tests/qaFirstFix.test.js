import test from 'node:test';
import assert from 'node:assert/strict';
import { createProgramStore } from '../src/Services/programStoreCore.js';
import { createMockStorage,subscribeMockStorageChanges } from '../src/Services/mockStorage.js';
import { withMockWriteLock } from '../src/Services/mockWriteLock.js';
import { programSessions,isProgramSessionOn,validateProgram } from '../src/Utils/programs.js';
import { filterCenters,centerSports } from '../src/Utils/centerSearch.js';
import { createCenterApplicationStore } from '../src/Services/centerApplicationStoreCore.js';
import { createLoginNavigation } from '../src/Services/loginNavigation.js';

const owner={id:'qa-owner',role:'CENTER_OPERATOR',isMock:true},member={id:'qa-one',role:'USER',isMock:true},second={...member,id:'qa-two'};
const center={id:'qa-center',binding:'seed:qa-center',ownerId:owner.id,name:'QA 센터',approvalStatus:'APPROVED',sports:['수영'],operatingHours:'09:00 ~ 21:00'};
const file={name:'qa.png',type:'image/png',size:100};
const values={name:'QA 프로그램',centerId:center.id,sport:'수영',description:'격리 테스트',fee:1000,startDate:'2026-11-20',endDate:'2026-12-20',weekdays:[1,3],startTime:'10:00',endTime:'11:00',capacity:3,applicationStart:'2026-11-01T00:00',applicationEnd:'2026-11-19T23:59'};
const facilityValues={name:'QA 시설',centerId:center.id,type:'체육관',description:'격리 테스트',hourlyFee:10000,weekdays:[0,1,2,3,4,5,6],openTime:'09:00',closeTime:'21:00',slotMinutes:60,rules:'테스트'};
const draft={date:'2026-11-23',startTime:'10:00',endTime:'11:00'};
function fixture(capacity=3){
 const disk=new Map(),key='playon.dev.programsAndReservations.v1',released=[];
 const storage={getItem:key=>disk.get(key)??null,setItem:(key,value)=>disk.set(key,value)};
 let image=0;
 const make=()=>createProgramStore({enabled:true,getCenters:()=>[center],persistence:createMockStorage(storage,key),now:()=>new Date('2026-11-15T00:00:00Z'),createImage:()=>`blob:qa-${++image}`,releaseImage:url=>released.push(url)});
 const seed=make(),program=seed.save(owner,{...values,capacity},file,null,'replace','qa-program-image'),facility=seed.saveFacility(owner,facilityValues,file,null,'replace','qa-facility-image');
 return{disk,key,storage,make,program,facility,released};
}
const conflict=error=>error.code==='MOCK_STORAGE_CONFLICT';

test('QA C01 stale instance cannot overwrite a saved enrollment; fresh retry preserves both members',()=>{
 const f=fixture(),a=f.make(),b=f.make();a.apply(member,f.program.id);
 const raw=f.disk.get(f.key);assert.throws(()=>b.apply(second,f.program.id),conflict);assert.equal(f.disk.get(f.key),raw);
 assert.equal(b.getMyDashboard(second).enrollments.length,0);assert.match(b.getSnapshot().storageError,/다른 탭/);
 const fresh=f.make();assert.equal(fresh.getMyDashboard(member).enrollments.length,1);fresh.apply(second,f.program.id);
 assert.equal(f.make().getProgram(f.program.id).applicantCount,2);
});
test('QA C01 capacity one cannot acknowledge both stale and fresh second applications',()=>{
 const f=fixture(1),a=f.make(),b=f.make();a.apply(member,f.program.id);
 assert.throws(()=>b.apply(second,f.program.id),conflict);assert.throws(()=>f.make().apply(second,f.program.id),/정원 마감/);
 assert.equal(f.make().getProgram(f.program.id).applicantCount,1);
});
test('QA C01 facility booking and program application share the same conflict boundary',()=>{
 const f=fixture(),a=f.make(),b=f.make();a.apply(member,f.program.id);
 assert.throws(()=>b.reserveFacility(second,f.facility.id,draft),conflict);assert.equal(b.getMyDashboard(second).facilities.length,0);
 const fresh=f.make();fresh.reserveFacility(second,f.facility.id,draft);
 assert.equal(f.make().getMyDashboard(member).enrollments.length,1);assert.equal(f.make().getMyDashboard(second).facilities.length,1);
});
test('QA C01 stale cancellations and reservation edits roll back instead of losing another change',()=>{
 const f=fixture(),setup=f.make(),enrollment=setup.apply(member,f.program.id),booking=setup.reserveFacility(member,f.facility.id,draft);
 const a=f.make(),b=f.make();a.manage(member,{type:'cancel-enrollment',id:enrollment.id});
 assert.throws(()=>b.manage(member,{type:'edit-facility',id:booking.id,draft:{...draft,startTime:'11:00',endTime:'12:00'}}),conflict);
 assert.equal(b.getMyDashboard(member).facilities[0].time,'10:00 ~ 11:00');
 assert.equal(f.make().getMyDashboard(member).enrollments[0].status,'취소 완료');
 const c=f.make(),d=f.make();c.manage(member,{type:'cancel-facility',id:booking.id});assert.throws(()=>d.apply(second,f.program.id),conflict);
 assert.equal(f.make().getMyDashboard(member).facilities[0].status,'예약 취소');
});
test('QA C01 failed program and facility image changes preserve old metadata and only release new URLs',()=>{
 const f=fixture(),a=f.make(),b=f.make(),old=b.getSnapshot().programs[0];
 b.attachImage('program',old.id,old.imageId,'blob:restored-old');a.apply(member,f.program.id);
 assert.throws(()=>b.save(owner,{...values,name:'stale edit'},file,old.id,'replace','new-image'),conflict);
 assert.equal(b.getProgram(old.id).imageUrl,'blob:restored-old');assert.equal(f.released.includes('blob:restored-old'),false);
 assert.equal(f.make().getProgram(old.id).imageId,'qa-program-image');
 assert.throws(()=>b.saveFacility(owner,facilityValues,file,f.facility.id,'replace','new-facility-image'),conflict);
 assert.equal(f.make().getFacility(f.facility.id).imageId,'qa-facility-image');assert.ok(f.released.length>=2);
});
test('QA C01 storage failure and corrupt/unknown payloads reject writes without overwriting stored bytes',()=>{
 for(const raw of ['{broken',JSON.stringify({version:99,keep:'unknown data'})]){
  let stored=raw;const persistence=createMockStorage({getItem:()=>stored,setItem:(_key,value)=>{stored=value;}},'test');
  const store=createProgramStore({enabled:true,getCenters:()=>[center],persistence});assert.throws(()=>store.save(owner,values,file));assert.equal(stored,raw);assert.equal(store.getPrograms().length,0);
 }
 const f=fixture(),bad=createMockStorage({getItem:()=>f.disk.get(f.key),setItem:()=>{throw new Error('quota');}},f.key);
 const store=createProgramStore({enabled:true,getCenters:()=>[center],persistence:bad,now:()=>new Date('2026-11-15T00:00:00Z')});
 assert.throws(()=>store.apply(member,f.program.id),/quota/);assert.equal(store.getProgram(f.program.id).applicantCount,0);assert.equal(f.make().getProgram(f.program.id).applicantCount,0);
});
test('QA C01 storage events detect the matching key and storage, then unsubscribe cleanly',()=>{
 const f=fixture(),a=f.make(),b=f.make(),events=new EventTarget();let notifications=0;b.subscribe(()=>notifications++);
 const stop=subscribeMockStorageChanges(events,f.storage,f.key,()=>b.checkForExternalChanges());a.apply(member,f.program.id);
 const emit=(key,storageArea=f.storage)=>events.dispatchEvent(Object.assign(new Event('storage'),{key,storageArea}));
 emit('other');emit(f.key,{});assert.equal(notifications,0);emit(f.key);assert.equal(notifications,1);assert.match(b.getSnapshot().storageError,/다른 탭/);
 stop();emit(null);assert.equal(notifications,1);
});
test('QA C01 Web Locks serialize asynchronous writes and unsupported browsers refuse before mutation',async()=>{
 const log=[];let queue=Promise.resolve();const locks={request(name,options,operation){assert.equal(name,'playon.dev.programsAndReservations.v1');assert.equal(options.mode,'exclusive');const task=queue.then(operation);queue=task.catch(()=>{});return task;}};
 const environment={window:{},navigator:{locks}};
 await Promise.all([withMockWriteLock(async()=>{log.push('a-start');await Promise.resolve();log.push('a-end');},environment),withMockWriteLock(()=>log.push('b'),environment)]);
 assert.deepEqual(log,['a-start','a-end','b']);let mutated=false;
 await assert.rejects(withMockWriteLock(()=>{mutated=true;},{window:{},navigator:{}}),/잠금/);assert.equal(mutated,false);
});
test('QA C01 version 1 and 2 restore without changing keys, enrollment IDs or image IDs',()=>{
 for(const version of [1,2]){const f=fixture(),setup=f.make(),row=setup.apply(member,f.program.id),raw=JSON.parse(f.disk.get(f.key));raw.version=version;f.disk.set(f.key,JSON.stringify(raw));
  const loaded=f.make();assert.equal(loaded.getMyDashboard(member).enrollments[0].id,row.id);assert.equal(loaded.getProgram(f.program.id).imageId,'qa-program-image');assert.equal(loaded.getFacility(f.facility.id).imageId,'qa-facility-image');
  loaded.apply(second,f.program.id);assert.equal(f.disk.size,1);assert.equal(JSON.parse(f.disk.get(f.key)).version,2);assert.equal(f.make().getProgram(f.program.id).applicantCount,2);
 }
});
test('QA C02 zero-session create and edit fail while valid enrollment and calendar share occurrences',()=>{
 const f=fixture(),store=f.make(),invalid={...values,endDate:'2026-11-20'};
 assert.ok(validateProgram(invalid,file).sessions);assert.throws(()=>store.save(owner,invalid,file));assert.throws(()=>store.save(owner,invalid,null,f.program.id));
 assert.equal(store.getProgram(f.program.id).endDate,'2026-12-20');const row=store.apply(member,f.program.id);assert.equal(row.date,'2026-11-23');
 assert.equal(store.getSchedule(center.id,'2026-11-20','program').length,0);assert.equal(store.getSchedule(center.id,row.date,'program')[0].id,f.program.id);
 const program=store.getProgram(f.program.id);let counted=0;for(let date=Date.parse(program.startDate);date<=Date.parse(program.endDate);date+=86400000)if(store.getSchedule(center.id,new Date(date).toISOString().slice(0,10),'program').length)counted++;
 assert.equal(counted,program.sessionCount);
});
test('QA C02 old zero-session programs and enrollments are retained but new applications are denied',()=>{
 const f=fixture(),setup=f.make(),row=setup.apply(member,f.program.id),raw=JSON.parse(f.disk.get(f.key));raw.programs[0].endDate='2026-11-20';f.disk.set(f.key,JSON.stringify(raw));
 const store=f.make();assert.equal(store.getPrograms().length,1);assert.equal(store.getProgram(f.program.id).imageId,'qa-program-image');assert.equal(store.getMyDashboard(member).enrollments[0].id,row.id);assert.equal(store.getMyDashboard(member).enrollments[0].date,'일정 확인 중');assert.throws(()=>store.apply(second,f.program.id),/일정 확인/);
 assert.ok(store.getFacility(f.facility.id));store.reserveFacility(second,f.facility.id,draft);assert.equal(f.make().getSnapshot().programs.length,1);
});
test('QA C03 first and next sessions cover month/year/leap boundaries and past session start times',()=>{
 const program={...values,startDate:'2026-12-31',endDate:'2027-01-10',weekdays:[1]};
 assert.deepEqual(programSessions(program,new Date('2026-12-30T00:00:00Z')),{firstSessionDate:'2027-01-04',nextSessionDate:'2027-01-04',sessionCount:1});
 assert.equal(programSessions(program,new Date('2027-01-04T01:01:00Z')).nextSessionDate,null);
 assert.equal(programSessions({...values,startDate:'2028-02-28',endDate:'2028-03-02',weekdays:[2]},new Date('2028-02-01')).firstSessionDate,'2028-02-29');
 assert.equal(programSessions(values,new Date('2026-11-23T01:00:00Z')).nextSessionDate,'2026-11-23');assert.equal(programSessions(values,new Date('2026-11-23T01:01:00Z')).nextSessionDate,'2026-11-25');
 assert.equal(isProgramSessionOn(values,'2026-11-20'),false);assert.equal(isProgramSessionOn(values,'2026-11-23'),true);
});
test('QA C03 period edits update member/home dates, ended programs have no next session, facility date stays unchanged',()=>{
 const f=fixture(),store=f.make(),row=store.apply(member,f.program.id);store.reserveFacility(member,f.facility.id,draft);
 store.save(owner,{...values,startDate:'2026-11-27'},null,f.program.id);const mine=store.getMyDashboard(member).enrollments[0];assert.equal(mine.firstSessionDate,'2026-11-30');assert.equal(mine.date,'2026-11-30');assert.equal(store.getMyReservations(member).find(item=>item.id===row.id).date,mine.date);assert.equal(store.getMyDashboard(member).facilities[0].date,draft.date);
 assert.equal(programSessions({...values,endDate:'2026-12-20'},new Date('2027-01-01')).nextSessionDate,null);
 store.manage(member,{type:'cancel-enrollment',id:row.id});const saved=JSON.parse(f.disk.get(f.key)).enrollments[0];assert.equal(Object.hasOwn(saved,'firstSessionDate'),false);assert.equal(Object.hasOwn(saved,'nextSessionDate'),false);
});
test('QA C06 sports options come only from current centers and combine with name/region and 10km filters',()=>{
 const rows=[{id:'a',name:'안양 수영',region:'안양',sports:['수영','헬스'],latitude:37.4,longitude:126.9},{id:'b',name:'안양 요가',region:'안양',sports:['요가'],latitude:37.4,longitude:126.91},{id:'c',name:'먼 수영',region:'수원',sports:['수영'],latitude:36,longitude:126.9},{id:'d',name:'좌표 없는 수영',region:'안양',sports:['수영'],latitude:null,longitude:null}];
 assert.deepEqual(new Set(centerSports(rows)),new Set(['수영','헬스','요가']));assert.equal(filterCenters(rows,'',null,'수영').length,3);assert.deepEqual(filterCenters(rows,'안양',rows[0],'수영').map(row=>row.id),['a']);assert.equal(filterCenters(rows,'수원',rows[0],'수영').length,0);assert.equal(filterCenters(rows,'',null,'').length,4);assert.equal(filterCenters(rows,'',null,'테니스').length,0);assert.equal(rows[0].distanceKm,undefined);
});
test('QA C05 operator can submit multiple centers but only approved owned centers can host resources',()=>{
 const centers=createCenterApplicationStore({seedCenters:[center],enabled:true,allowReview:true});
 const getCenters=()=>centers.getSnapshot().managedCenters.map(row=>{const app=centers.getSnapshot().applications.find(item=>item.id===row.id);return {...row,ownerId:app?.ownerId||row.ownerId,binding:app?`${app.id}:${app.submittedAt}`:row.binding};});
 const store=createProgramStore({enabled:true,getCenters,now:()=>new Date('2026-11-15T00:00:00Z')}),existing=store.save(owner,values,file);
 const application={name:'추가 센터',representative:'가상',contact:'010-0000-0000',address:'가상 테스트 주소',description:'격리 테스트',sports:['수영'],operatingHours:'09:00 ~ 21:00',facilities:'격리 테스트'};
 const pending=centers.submit({user:owner,values:application,image:file});assert.equal(centers.getMy(owner).length,1);assert.equal(centers.getApproved().some(row=>row.id===pending.id),false);
 assert.throws(()=>store.save(owner,{...values,centerId:pending.id},file));assert.throws(()=>store.saveFacility(owner,{...facilityValues,centerId:pending.id},file));assert.ok(store.getOwnedPrograms(owner).some(row=>row.id===existing.id));
 centers.review(pending.id,'APPROVED');const added=store.save(owner,{...values,centerId:pending.id},file),resource=store.saveFacility(owner,{...facilityValues,centerId:pending.id},file);assert.equal(added.centerId,pending.id);assert.equal(resource.centerId,pending.id);assert.equal(store.getProgram(existing.id).centerId,center.id);
 assert.throws(()=>store.save({...owner,id:'other-owner'},values,null,existing.id));assert.throws(()=>store.getApplicants({...owner,id:'other-owner'},added.id));
 const rejected=centers.submit({user:owner,values:{...application,name:'반려 센터'},image:file});centers.review(rejected.id,'REJECTED','테스트');assert.equal(centers.getApproved().some(row=>row.id===rejected.id),false);
 assert.throws(()=>centers.submit({user:{...owner,role:'ADMIN'},values:application,image:file}));
});
test('QA C05 return navigation permits operator registration without opening member-only or admin pages',()=>{
 const navigation=createLoginNavigation();navigation.remember('#/center-register');assert.equal(navigation.consume(owner),'#/center-register');navigation.remember('#/mypage');assert.equal(navigation.consume(owner),'#/main');navigation.remember('#/center-register');assert.equal(navigation.consume({...owner,role:'ADMIN'}),'#/main');
});
