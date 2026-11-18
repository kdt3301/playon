import test from 'node:test';
import assert from 'node:assert/strict';
import { createProgramStore } from '../src/Services/programStoreCore.js';
import { createMockStorage } from '../src/Services/mockStorage.js';
import { bookingErrors,facilitySlots } from '../src/Utils/facilities.js';
import { createScheduleCache } from '../src/Services/scheduleCache.js';
const owner={id:'owner',role:'CENTER_OPERATOR',isMock:true},admin={id:'admin',role:'ADMIN',isMock:true},member={id:'member',role:'USER',isMock:true};
const values={name:'시설',centerId:'c',type:'체육관',description:'test',rules:'test',weekdays:[0,1,2,3,4,5,6],openTime:'09:00',closeTime:'21:00',slotMinutes:60,hourlyFee:1000};
const file=new File(['test'],'test.png',{type:'image/png'});
function fixture(){const centers=[{id:'c',binding:'binding',ownerId:owner.id,approvalStatus:'APPROVED',name:'센터',sports:['헬스']}],map=new Map(),create=()=>createProgramStore({enabled:true,getCenters:()=>centers,now:()=>new Date('2026-11-16T03:30:00Z'),persistence:createMockStorage({getItem:key=>map.get(key)||null,setItem:(key,value)=>map.set(key,value)},'test')});return{store:create(),create,centers};}
test('facility activation reverses deactivation without deleting images, numbers or bookings; center approval still controls publicity',()=>{
 const {store,create,centers}=fixture(),f=store.saveFacility(owner,values,file,null,'replace','image-preserved'),booking=store.reserveFacility(member,f.id,{date:'2026-11-22',startTime:'10:00',endTime:'11:00'});
 store.setFacilityStatus(owner,f.id,'INACTIVE');assert.equal(store.getFacility(f.id),null);assert.throws(()=>store.reserveFacility(member,f.id,{date:'2026-11-22',startTime:'11:00',endTime:'12:00'}));
 const restored=create();assert.equal(restored.getFacility(f.id),null);assert.equal(restored.getSnapshot().facilityCatalog[0].imageId,'image-preserved');restored.setFacilityStatus(owner,f.id,'ACTIVE');assert.equal(restored.getFacility(f.id).id,f.id);assert.equal(restored.getMyDashboard(member).facilities[0].displayNumber,booking.displayNumber);
 centers[0].approvalStatus='SUSPENDED';assert.equal(restored.getFacility(f.id),null);assert.deepEqual(restored.getFacilities(),[]);assert.throws(()=>restored.reserveFacility(member,f.id,{date:'2026-11-22',startTime:'11:00',endTime:'12:00'}));
});
test('availability uses exact facility, date and half-open interval, cancellation and operator blocks',()=>{
 const facility={...values,id:'f'},date='2026-11-22',context={now:new Date('2026-11-16T03:30:00Z'),center:{},reservations:[{id:'r',facilityId:'f',date,time:'10:00 ~ 12:00',status:'예약 확정'},{id:'other-date',facilityId:'f',date:'2026-11-23',time:'12:00 ~ 13:00',status:'예약 확정'},{id:'other-facility',facilityId:'other',date,time:'12:00 ~ 13:00',status:'예약 확정'},{id:'cancelled',facilityId:'f',date,time:'12:00 ~ 13:00',status:'예약 취소'}],blocks:[{facilityId:'f',date,startTime:'14:00',endTime:'15:00'}]};
 const slots=facilitySlots(facility,date,context),slot=time=>slots.find(row=>row.startTime===time);assert.equal(slot('09:00').available,true);assert.equal(slot('10:00').reasonCode,'BOOKED');assert.equal(slot('11:00').reasonCode,'BOOKED');assert.equal(slot('12:00').available,true);assert.equal(slot('14:00').reasonCode,'BLOCKED');assert.equal(slot('15:00').available,true);
 for(const row of slots)assert.equal(row.available,Object.keys(bookingErrors(facility,{date,startTime:row.startTime,endTime:row.endTime},context)).length===0);
 const today=facilitySlots(facility,'2026-11-16',context);assert.equal(today.find(row=>row.startTime==='12:00').reasonCode,'PAST');assert.equal(today.find(row=>row.startTime==='13:00').available,true);
 context.reservations[0].status='예약 취소';assert.equal(facilitySlots(facility,date,context).find(row=>row.startTime==='10:00').available,true);
});
test('explicit activation can restore an old soft-hidden facility without fabricating missing images or changing IDs',()=>{
 const center={id:'c',binding:'binding',name:'센터',ownerId:owner.id,approvalStatus:'APPROVED',sports:['헬스']},resource={...values,id:'legacy-facility',centerBinding:'binding',deleted:true,imageId:null,imageUrl:null};
 const store=createProgramStore({enabled:true,getCenters:()=>[center],seedFacilityCatalog:[resource]});assert.equal(store.getFacility(resource.id),null);assert.throws(()=>store.setFacilityStatus({...owner,id:'other'},resource.id,'ACTIVE'));
 store.setFacilityStatus(owner,resource.id,'ACTIVE');assert.equal(store.getFacility(resource.id).id,resource.id);assert.equal(store.getFacility(resource.id).imageId,null);assert.equal(store.getSnapshot().facilityCatalog.length,1);
});
test('month cache reuses day events and invalidates on bookings, center changes and time, without omitting days',()=>{
 let revision={},centers={},now=0,calls=0;const cache=createScheduleCache({getRevision:()=>revision,getCenterRevision:()=>centers,now:()=>now,getEvents:()=>{calls++;return[{kind:'facility',slots:[{available:true}]}];}});
 const first=cache.month('c','2026-11','all');assert.equal(first.length,42);assert.equal(calls,42);assert.equal(cache.month('c','2026-11','all'),first);cache.day('c',first[0].date);assert.equal(calls,42);
 cache.month('c','2026-12','all');assert.ok(calls<84);revision={};cache.month('c','2026-11');assert.ok(calls>=84);const before=calls;centers={};cache.month('c','2026-11');assert.equal(calls,before+42);now=30001;cache.month('c','2026-11');assert.equal(calls,before+84);
});
test('platform administrators cannot read or process individual consultations; owning operators retain access',()=>{
 const {store}=fixture(),p=store.save(owner,{name:'상담 프로그램',centerId:'c',sport:'헬스',description:'test',fee:100,startDate:'2026-12-01',endDate:'2026-12-31',weekdays:[0,1,2,3,4,5,6],startTime:'10:00',endTime:'11:00',capacity:10,applicationStart:'2026-11-01T00:00',applicationEnd:'2026-12-31T00:00',applicationType:'consultation'},file),row=store.requestConsultation(member,p.id,{contact:'010-0000-0000',consultationMethod:'전화 상담',consent:true});
 assert.throws(()=>store.getOperatorConsultations(admin));assert.throws(()=>store.updateConsultation(admin,row.id,{status:'상담 완료'}));assert.deepEqual(store.getOperatorConsultations({...owner,id:'outsider'}),[]);assert.throws(()=>store.updateConsultation({...owner,id:'outsider'},row.id,{status:'상담 완료'}));assert.equal(store.getOperatorConsultations(owner)[0].id,row.id);store.updateConsultation(owner,row.id,{status:'상담 완료'});assert.equal(store.getMyConsultations(member)[0].status,'상담 완료');
});
