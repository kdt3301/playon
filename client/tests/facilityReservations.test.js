import test from 'node:test';
import assert from 'node:assert/strict';
import { createProgramStore } from '../src/Services/programStoreCore.js';
import { createMockStorage } from '../src/Services/mockStorage.js';
import { centerAllows,validateFacility } from '../src/Utils/facilities.js';
import { summarizeMonth,monthCells,shiftMonth } from '../src/Utils/schedules.js';
const owner={id:'owner-a',role:'CENTER_OPERATOR',isMock:true},otherOwner={...owner,id:'owner-b'},member={id:'private-member-a',role:'USER',isMock:true},other={...member,id:'private-member-b'};
const file={name:'facility.png',type:'image/png',size:100};
const values={name:'개발 시설',centerId:'center-a',type:'체육관',description:'개발용',hourlyFee:'20000',weekdays:[0,1,2,3,4,5,6],openTime:'09:00',closeTime:'21:00',slotMinutes:'60',rules:'개발 안내'};
function fixture(extra={}){const centers=[{id:'center-a',binding:'binding-a',name:'가상 센터 A',ownerId:owner.id,approvalStatus:'APPROVED',sports:['헬스'],operatingHours:'09:00 ~ 21:00'},{id:'center-b',binding:'binding-b',name:'가상 센터 B',ownerId:otherOwner.id,approvalStatus:'APPROVED',sports:['헬스']}];let images=0;const released=[];const store=createProgramStore({enabled:true,getCenters:()=>centers,now:()=>new Date('2026-11-15T00:00:00Z'),createImage:()=>`blob:facility-${++images}`,releaseImage:url=>released.push(url),...extra});return{store,centers,released};}
const draft=(startTime='10:00',endTime='11:00',date='2026-11-16')=>({date,startTime,endTime});
test('only approved owners can manage facilities and inspect detailed reservations',()=>{
 const {store,centers}=fixture();assert.throws(()=>store.saveFacility(otherOwner,values,file));centers[0].approvalStatus='PENDING';assert.throws(()=>store.saveFacility(owner,values,file));centers[0].approvalStatus='APPROVED';
 const resource=store.saveFacility(owner,values,file);assert.equal(store.getFacilities().length,1);assert.throws(()=>store.saveFacility(otherOwner,values,null,resource.id));assert.throws(()=>store.removeFacility(otherOwner,resource.id));assert.throws(()=>store.getFacilityReservations(otherOwner,resource.id));
 centers[0].approvalStatus='SUSPENDED';assert.equal(store.getFacilities().length,0);assert.throws(()=>store.reserveFacility(member,resource.id,draft()));
});
test('confirmed bookings reject overlaps but permit adjacent times and restore availability after cancel',()=>{
 const {store}=fixture(),resource=store.saveFacility(owner,values,file),first=store.reserveFacility(member,resource.id,draft());
 assert.equal(first.reservationStatus,'CONFIRMED');assert.equal(first.estimatedFee,20000);
 assert.throws(()=>store.reserveFacility(other,resource.id,draft()));assert.throws(()=>store.reserveFacility(other,resource.id,draft('09:00','12:00')));
 const next=store.reserveFacility(other,resource.id,draft('11:00','12:00'));assert.equal(next.status,'예약 확정');
 assert.equal(store.getFacilitySlots(resource.id,'2026-11-16').find(row=>row.startTime==='10:00').available,false);
 store.manage(member,{type:'cancel-facility',id:first.id});assert.equal(store.getMyDashboard(member).facilities[0].reservationStatus,'CANCELLED');assert.equal(store.getMyReservations(member)[0].status,'예약 취소');
 assert.equal(store.getFacilitySlots(resource.id,'2026-11-16').find(row=>row.startTime==='10:00').available,true);assert.throws(()=>store.manage(member,{type:'cancel-facility',id:first.id}));
});
test('rescheduling excludes the member own booking but never another member booking',()=>{
 const {store}=fixture(),resource=store.saveFacility(owner,values,file),mine=store.reserveFacility(member,resource.id,draft());store.reserveFacility(other,resource.id,draft('11:00','12:00'));
 assert.equal(store.getOwnReservationSlots(member,mine.id,'2026-11-16').find(row=>row.startTime==='10:00').available,true);
 assert.throws(()=>store.getOwnReservationSlots(other,mine.id,'2026-11-16'));assert.throws(()=>store.manage(member,{type:'edit-facility',id:mine.id,draft:draft('11:00','12:00')}));
 store.manage(member,{type:'edit-facility',id:mine.id,draft:draft('12:00','14:00')});const changed=store.getMyReservations(member)[0];assert.equal(changed.time,'12:00 ~ 14:00');assert.equal(changed.estimatedFee,40000);
 assert.equal(store.getFacilitySlots(resource.id,'2026-11-16').find(row=>row.startTime==='10:00').available,true);assert.equal(store.getFacilitySlots(resource.id,'2026-11-16').find(row=>row.startTime==='12:00').available,false);
});
test('past dates, invalid units, closed weekdays, center hours and blocked slots are enforced',()=>{
 const {store,centers}=fixture(),resource=store.saveFacility(owner,values,file);
 centers[0].status='임시 휴관';assert.throws(()=>store.reserveFacility(member,resource.id,draft()));centers[0].status='운영 중';
 for(const value of [draft('10:00','11:00','2026-11-14'),draft('08:00','09:00'),draft('10:30','11:30'),draft('11:00','10:00')])assert.throws(()=>store.reserveFacility(member,resource.id,value));
 centers[0].operatingHours='평일 10:00 ~ 18:00 / 주말 휴무';assert.throws(()=>store.reserveFacility(member,resource.id,draft('09:00','10:00')));assert.throws(()=>store.reserveFacility(member,resource.id,draft('10:00','11:00','2026-11-21')));
 const block=store.blockFacility(owner,resource.id,draft('14:00','16:00'));assert.throws(()=>store.reserveFacility(member,resource.id,draft('14:00','15:00')));assert.throws(()=>store.blockFacility(otherOwner,resource.id,draft('12:00','13:00')));
 store.unblockFacility(owner,resource.id,block.id);assert.ok(store.reserveFacility(member,resource.id,draft('14:00','15:00')));assert.throws(()=>store.blockFacility(owner,resource.id,draft('14:00','15:00')));
});
test('public schedules derive recurring programs and slots without private booking identifiers',()=>{
 const {store}=fixture(),resource=store.saveFacility(owner,values,file),booking=store.reserveFacility(member,resource.id,draft());
 const program=store.save(owner,{name:'월요일 수업',centerId:'center-a',sport:'헬스',description:'테스트',fee:0,startDate:'2026-11-16',endDate:'2026-11-20',weekdays:[1],startTime:'10:00',endTime:'11:00',capacity:10,applicationStart:'2026-11-01T00:00',applicationEnd:'2026-11-19T23:59'},file);
 const events=store.getSchedule('center-a','2026-11-16');assert.ok(events.some(row=>row.id===program.id));assert.equal(store.getSchedule('center-a','2026-11-17','program').length,0);assert.equal(store.getSchedule('center-a','2026-11-23','program').length,0);
 const publicJson=JSON.stringify(events);for(const secret of ['memberId',member.id,booking.id,'appliedAt'])assert.equal(publicJson.includes(secret),false);
 const before=summarizeMonth('2026-11',date=>store.getSchedule('center-a',date)).find(row=>row.date==='2026-11-16').availableSlots;
 store.manage(member,{type:'cancel-facility',id:booking.id});const after=summarizeMonth('2026-11',date=>store.getSchedule('center-a',date)).find(row=>row.date==='2026-11-16').availableSlots;assert.equal(after,before+1);
 assert.equal(monthCells('2026-11').length,42);assert.equal(shiftMonth('2026-12',1),'2027-01');assert.equal(shiftMonth('2026-01',-1),'2025-12');
});
test('resource edits preserve existing bookings and nonpublic facilities retain member history',()=>{
 const {store,released}=fixture(),resource=store.saveFacility(owner,values,file),booking=store.reserveFacility(member,resource.id,draft());
 assert.throws(()=>store.saveFacility(owner,{...values,closeTime:'10:00'},null,resource.id));
 store.saveFacility(owner,{...values,name:'수정 시설'},null,resource.id);assert.equal(store.getMyDashboard(member).facilities[0].facilityName,'수정 시설');
 store.removeFacility(owner,resource.id);assert.equal(store.getFacilities().length,0);assert.equal(store.getMyDashboard(member).facilities.length,1);assert.deepEqual(released,['blob:facility-1']);
 store.manage(member,{type:'cancel-facility',id:booking.id});assert.equal(store.getMyDashboard(member).facilities[0].status,'예약 취소');
});
test('version 1 legacy bookings migrate to shared facility IDs without replacing existing member records',()=>{
 const map=new Map(),persistence=createMockStorage({getItem:key=>map.get(key)||null,setItem:(key,value)=>map.set(key,value)},'shared');
 map.set('shared',JSON.stringify({version:1,programs:[],enrollments:[],facilities:[{id:'legacy',memberId:member.id,facilityName:'이전 시설',centerName:'가상 센터 A',date:'2026-11-16',time:'10:00 ~ 11:00',status:'예약 확정 (예시)',isLegacyFixture:true}]}));
 const seed={...values,id:'seed-facility',centerBinding:'binding-a',centerName:'가상 센터 A',hourlyFee:20000,slotMinutes:60,deleted:false};
 const {store}=fixture({persistence,seedFacilityCatalog:[seed],legacyFacilityLinks:{legacy:'seed-facility'}});
 assert.equal(store.getMyDashboard(member).facilities[0].facilityId,'seed-facility');assert.throws(()=>store.reserveFacility(other,'seed-facility',draft()));
 store.manage(member,{type:'cancel-facility',id:'legacy'});const restored=fixture({persistence,seedFacilityCatalog:[seed]}).store;assert.equal(restored.getMyDashboard(member).facilities[0].reservationStatus,'CANCELLED');assert.equal(JSON.parse(map.get('shared')).version,2);
});
test('facility metadata and known center time ranges are validated without inventing unavailable center data',()=>{
 assert.deepEqual(validateFacility(values,file),{});assert.ok(validateFacility({...values,slotMinutes:0},file).slotMinutes);assert.ok(validateFacility({...values,hourlyFee:-1},file).hourlyFee);assert.ok(validateFacility({...values,weekdays:[]},file).weekdays);assert.ok(validateFacility(values,{...file,size:6*1024*1024}).image);
 assert.equal(centerAllows({operatingHours:'09:00 ~ 18:00'},'2026-11-16',10*60,11*60),true);assert.equal(centerAllows({operatingHours:'09:00 ~ 18:00'},'2026-11-16',18*60,19*60),false);assert.equal(centerAllows({operatingHours:'운영 시간 확인 예정'},'2026-11-16',10*60,11*60),true);
});
