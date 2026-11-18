import test from 'node:test';
import assert from 'node:assert/strict';
import { createProgramStore } from '../src/Services/programStoreCore.js';
import { createMockStorage } from '../src/Services/mockStorage.js';
import { validateConsultation } from '../src/Utils/consultations.js';
const owner={id:'owner',role:'CENTER_OPERATOR',isMock:true},member={id:'member',displayName:'테스트 회원',role:'USER',isMock:true},other={...member,id:'other'};
const center={id:'c',name:'가상 센터',binding:'c-1',ownerId:owner.id,approvalStatus:'APPROVED',sports:['헬스']};
const values={name:'상담 프로그램',centerId:'c',sport:'헬스',description:'test',fee:10000,startDate:'2027-01-01',endDate:'2027-02-28',weekdays:[0,1,2,3,4,5,6],startTime:'10:00',endTime:'11:00',capacity:1,applicationStart:'2026-11-01T00:00',applicationEnd:'2027-01-01T23:59',applicationType:'consultation'};
const form={contact:'010-0000-0000',consultationMethod:'전화 상담',consent:true,message:'가상 문의'};
function fixture(){const map=new Map();let reject=false;const storage={getItem:key=>map.get(key)||null,setItem:(key,value)=>{if(reject)throw Error('disk full');map.set(key,value);}},create=()=>createProgramStore({enabled:true,getCenters:()=>[center],persistence:createMockStorage(storage,'test'),now:()=>new Date('2026-11-16T00:00:00Z')});const store=create(),program=store.save(owner,values,new File(['test'],'test.png',{type:'image/png'}),null,'replace','image-fixture');return{store,program,create,map,reject:value=>{reject=value;}};}
test('consultation validation requires contact, method and explicit consent',()=>{
 assert.deepEqual(Object.keys(validateConsultation({})),['contact','consultationMethod','consent']);assert.deepEqual(validateConsultation(form),{});assert.ok(validateConsultation({...form,consent:'true'}).consent);
});
test('consultation reception and completion do not consume seats; only member consent creates enrollment',()=>{
 const {store,program}=fixture();assert.throws(()=>store.requestConsultation(null,program.id,form));assert.throws(()=>store.apply(member,program.id));
 const row=store.requestConsultation(member,program.id,form);assert.equal(store.getProgram(program.id).applicantCount,0);assert.throws(()=>store.requestConsultation(member,program.id,form));
 assert.throws(()=>store.confirmConsultation(member,row.id));assert.throws(()=>store.updateConsultation(owner,row.id,{status:'수강 확정'}));
 store.updateConsultation(owner,row.id,{status:'상담 진행 중',memo:'운영자 메모'});store.updateConsultation(owner,row.id,{status:'상담 완료'});
 assert.equal(store.getProgram(program.id).applicantCount,0);assert.equal(store.getMyConsultations(member)[0].memo,undefined);
 const application=store.confirmConsultation(member,row.id);assert.equal(store.getMyConsultations(member)[0].confirmedApplicationId,application.id);assert.equal(store.getMyDashboard(member).enrollments[0].id,application.id);assert.equal(store.getPopular()[0].applicantCount,1);assert.equal(store.getMyReservations(member)[0].programId,program.id);
 assert.throws(()=>store.confirmConsultation(member,row.id));assert.throws(()=>store.cancelConsultation(member,row.id));
 store.manage(member,{type:'cancel-enrollment',id:application.id});assert.equal(store.getProgram(program.id).applicantCount,0);assert.equal(store.getMyConsultations(member)[0].status,'수강 확정');
});
test('member and operator queries enforce ownership, with no private contact on public programs',()=>{
 const {store,program}=fixture(),row=store.requestConsultation(member,program.id,form);
 assert.deepEqual(store.getMyConsultations(other),[]);assert.deepEqual(store.getOperatorConsultations({...owner,id:'outsider'}),[]);
 assert.throws(()=>store.cancelConsultation(other,row.id));assert.throws(()=>store.confirmConsultation(other,row.id));assert.throws(()=>store.updateConsultation({...owner,id:'outsider'},row.id,{memo:'forbidden'}));
 assert.equal(store.getPrograms()[0].contact,undefined);assert.equal(store.getPopular()[0].message,undefined);assert.equal(store.getMyReservations(other).length,0);
 assert.equal(store.getOperatorConsultations(owner)[0].contact,form.contact);
});
test('concurrent candidates compete for shared capacity at confirmation, not consultation reception',()=>{
 const {store,program}=fixture(),first=store.requestConsultation(member,program.id,form),second=store.requestConsultation(other,program.id,form);
 store.updateConsultation(owner,first.id,{status:'상담 완료'});store.updateConsultation(owner,second.id,{status:'상담 완료'});
 store.confirmConsultation(member,first.id);assert.throws(()=>store.confirmConsultation(other,second.id),/정원/);assert.equal(store.getMyConsultations(other)[0].status,'상담 완료');assert.equal(store.getProgram(program.id).applicantCount,1);
});
test('active consultations block unsafe application-type changes; cancellation preserves history and permits retry',()=>{
 const {store,program}=fixture(),row=store.requestConsultation(member,program.id,form);
 assert.throws(()=>store.save(owner,{...values,applicationType:'direct'},null,program.id));store.cancelConsultation(member,row.id);assert.equal(store.getMyConsultations(member)[0].status,'상담 취소');
 const next=store.requestConsultation(member,program.id,form);assert.notEqual(next.id,row.id);store.cancelConsultation(member,next.id);store.save(owner,{...values,applicationType:'direct'},null,program.id);assert.equal(store.getProgram(program.id).applicationType,'direct');
 const application=store.apply(member,program.id);assert.ok(application.id);assert.throws(()=>store.apply(member,program.id));assert.throws(()=>store.save(owner,values,null,program.id));
});
test('reload preserves consultations, links, notes and legacy program data without image or facility resets',()=>{
 const {store,program,create,map}=fixture(),row=store.requestConsultation(member,program.id,form);store.updateConsultation(owner,row.id,{status:'상담 완료',memo:'test note'});store.confirmConsultation(member,row.id);
 const reload=create();assert.equal(reload.getMyConsultations(member)[0].status,'수강 확정');assert.equal(reload.getOperatorConsultations(owner)[0].memo,'test note');assert.equal(reload.getProgram(program.id).imageId,'image-fixture');assert.equal(reload.getProgram(program.id).applicantCount,1);
 const old=JSON.parse(map.get('test'));delete old.consultations;delete old.programs[0].applicationType;old.version=1;map.set('test',JSON.stringify(old));const legacy=create();assert.equal(legacy.getProgram(program.id).applicationType,'direct');assert.equal(legacy.getProgram(program.id).applicantCount,1);assert.equal(legacy.getMyConsultations(member).length,0);
});
test('failed atomic confirmation rolls back BOTH consultation and enrollment',()=>{
 const {store,program,reject}=fixture(),row=store.requestConsultation(member,program.id,form);store.updateConsultation(owner,row.id,{status:'상담 완료'});reject(true);
 assert.throws(()=>store.confirmConsultation(member,row.id));assert.equal(store.getMyConsultations(member)[0].status,'상담 완료');assert.equal(store.getProgram(program.id).applicantCount,0);assert.equal(store.getMyDashboard(member).enrollments.length,0);
});
