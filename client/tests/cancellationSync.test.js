import test from 'node:test';
import assert from 'node:assert/strict';
import { createProgramStore } from '../src/Services/programStoreCore.js';
import { createMockStorage } from '../src/Services/mockStorage.js';
import { historyRecords,actualRecordCount,courseConsultations,isCancelledRecord } from '../src/Utils/recordHistory.js';
import { reservationPreview } from '../src/Utils/reservationPreview.js';
import { normalizeEnrollment } from '../src/Utils/enrollments.js';
import { normalizeFacilityReservation } from '../src/Utils/facilities.js';
const owner={id:'owner',role:'CENTER_OPERATOR',isMock:true},member={id:'member',role:'USER',isMock:true},other={...member,id:'other'};
const stamp='2026-11-15T00:00:00.000Z',file={name:'test.png',type:'image/png',size:100};
const values={name:'초급 수영 1부',centerId:'center',sport:'수영',description:'격리 검수',fee:10000,startDate:'2026-11-20',endDate:'2026-12-20',weekdays:[0,1,2,3,4,5,6],startTime:'10:00',endTime:'11:00',capacity:2,applicationStart:'2026-11-01T00:00',applicationEnd:'2026-11-19T23:59'};
function fixture(){const bytes=new Map(),storage={getItem:k=>bytes.get(k)??null,setItem:(k,v)=>bytes.set(k,v)},centers=[{id:'center',name:'가상 센터',binding:'binding',ownerId:owner.id,approvalStatus:'APPROVED',sports:['수영']}];let reject=false;
 const create=()=>createProgramStore({enabled:true,getCenters:()=>centers,now:()=>new Date(stamp),persistence:createMockStorage({...storage,setItem(k,v){if(reject)throw new Error('quota');storage.setItem(k,v);}},'records'),createImage:()=> 'blob:fixture'});
 const store=create(),program=store.save(owner,values,file,null,'keep','program-image');return{store,program,create,bytes,reject:value=>reject=value};}
test('course cancellation synchronizes active/history, home, counts, popularity and reapplication without losing other members',()=>{
 const {store,program,create}=fixture(),first=store.apply(member,program.id),second=store.apply(other,program.id);let updates=0;store.subscribe(()=>updates++);
 store.manage(member,{type:'cancel-enrollment',id:first.id});assert.equal(updates,1);const dashboard=store.getMyDashboard(member),cancelled=historyRecords(dashboard.enrollments,true)[0];assert.equal(historyRecords(dashboard.enrollments).length,0);assert.equal(cancelled.id,first.id);assert.equal(cancelled.displayNumber,first.displayNumber);assert.equal(cancelled.cancelledAt,stamp);assert.equal(reservationPreview(store.getMyReservations(member)).length,0);
 assert.equal(store.getProgram(program.id).applicantCount,1);assert.equal(store.getProgram(program.id).remainingSeats,1);assert.equal(store.getPopular()[0].applicantCount,1);assert.equal(store.getMyDashboard(other).enrollments[0].id,second.id);assert.throws(()=>store.manage(member,{type:'cancel-enrollment',id:first.id}));
 const reapplication=store.apply(member,program.id);assert.notEqual(reapplication.id,first.id);assert.notEqual(reapplication.displayNumber,first.displayNumber);assert.equal(historyRecords(store.getMyDashboard(member).enrollments).length,1);assert.equal(historyRecords(store.getMyDashboard(member).enrollments,true)[0].displayNumber,first.displayNumber);assert.throws(()=>store.apply(member,program.id));
 const restored=create();assert.equal(restored.getMyDashboard(member).enrollments.find(r=>r.id===first.id).cancelledAt,stamp);assert.equal(restored.getProgram(program.id).imageId,'program-image');assert.equal(restored.getSnapshot().enrollments.length,3);
});
test('facility cancellation releases only its slot, retains adjacent bookings and blocks, and updates owner records after reload',()=>{
 const {store,create}=fixture(),facility=store.saveFacility(owner,{name:'체육관',centerId:'center',type:'체육관',description:'검수',hourlyFee:1000,weekdays:[0,1,2,3,4,5,6],openTime:'09:00',closeTime:'21:00',slotMinutes:60,rules:'안내'},file,null,'keep','facility-image');
 const draft={date:'2026-11-20',startTime:'10:00',endTime:'11:00'},booking=store.reserveFacility(member,facility.id,draft),adjacent=store.reserveFacility(other,facility.id,{...draft,startTime:'11:00',endTime:'12:00'});store.blockFacility(owner,facility.id,{...draft,startTime:'12:00',endTime:'13:00'});
 store.manage(member,{type:'cancel-facility',id:booking.id});const slots=store.getFacilitySlots(facility.id,draft.date);assert.equal(slots.find(r=>r.startTime==='10:00').available,true);assert.equal(slots.find(r=>r.startTime==='11:00').available,false);assert.equal(slots.find(r=>r.startTime==='12:00').reasonCode,'BLOCKED');assert.equal(historyRecords(store.getMyDashboard(member).facilities).length,0);assert.equal(reservationPreview(store.getMyReservations(member)).length,0);
 const cancelled=store.getFacilityReservations(owner,facility.id).find(r=>r.id===booking.id);assert.equal(cancelled.status,'예약 취소');assert.equal(cancelled.cancelledAt,stamp);assert.equal(cancelled.displayNumber,booking.displayNumber);assert.throws(()=>store.manage(member,{type:'cancel-facility',id:booking.id}));assert.equal(store.getMyDashboard(other).facilities[0].id,adjacent.id);
 const restored=create();assert.equal(restored.getMyDashboard(member).facilities[0].cancelledAt,stamp);assert.equal(restored.getFacility(facility.id).imageId,'facility-image');assert.ok(restored.reserveFacility(other,facility.id,draft));
});
test('cancel failures roll back timestamps, capacity, occupancy and stored bytes',()=>{
 const f=fixture(),application=f.store.apply(member,f.program.id),before=f.bytes.get('records');f.reject(true);assert.throws(()=>f.store.manage(member,{type:'cancel-enrollment',id:application.id}));assert.equal(f.bytes.get('records'),before);assert.equal(f.store.getProgram(f.program.id).applicantCount,1);assert.equal(f.store.getMyDashboard(member).enrollments[0].cancelledAt,undefined);
});
test('cancel aliases are compatible, examples and confirmed consultation duplicates never enter real home counts',()=>{
 const old=normalizeEnrollment({id:'old',enrollmentStatus:'APPLIED',status:'취소 완료 (예시)'}),facility=normalizeFacilityReservation({id:'f',reservationStatus:'CONFIRMED',status:'취소 완료'});assert.equal(old.enrollmentStatus,'CANCELLED');assert.equal(old.isLegacyFixture,true);assert.equal(old.cancelledAt,undefined);assert.equal(facility.reservationStatus,'CANCELLED');assert.ok(isCancelledRecord(facility));
 const records=[old,facility,{id:'example',isLegacyFixture:true,status:'신청 완료'},{id:'done',status:'수강 확정'},{id:'active',status:'신청 완료'}];assert.deepEqual(reservationPreview(records).map(r=>r.id),['active']);assert.equal(actualRecordCount([old,records[2],records[4]]),1);assert.deepEqual(courseConsultations([{id:'s',status:'수강 확정',confirmedApplicationId:'c'}],[{id:'c',status:'취소 완료'}]),[]);
});
test('example applications linked to a program do not consume actual capacity or popularity counts',()=>{
 const f=fixture(),payload=JSON.parse(f.bytes.get('records'));payload.enrollments=[{id:'example',memberId:member.id,programId:f.program.id,programName:values.name,centerName:'가상 센터',status:'신청 완료 (예시)',enrollmentStatus:'APPLIED',appliedAt:stamp,isLegacyFixture:true}];f.bytes.set('records',JSON.stringify(payload));const restored=f.create();assert.equal(restored.getProgram(f.program.id).applicantCount,0);assert.equal(restored.getProgram(f.program.id).remainingSeats,2);assert.ok(restored.apply(member,f.program.id));assert.equal(restored.getPopular()[0].applicantCount,1);
});
