import test from 'node:test';
import assert from 'node:assert/strict';
import { nextReservationNumber,reservationNumber } from '../src/Utils/reservationNumbers.js';
import { createProgramStore } from '../src/Services/programStoreCore.js';
import { createMockStorage } from '../src/Services/mockStorage.js';
const now=()=>new Date('2026-11-16T15:30:00Z'); // Korean issue date: November 17.
const owner={id:'owner',isMock:true,role:'CENTER_OPERATOR'},member={id:'member',isMock:true,role:'USER',displayName:'가상 회원'};
const center={id:'c',binding:'b',ownerId:owner.id,name:'가상 센터',approvalStatus:'APPROVED',sports:['헬스']};
const values={name:'가상 프로그램',centerId:'c',sport:'헬스',description:'test',fee:1000,startDate:'2026-12-01',endDate:'2027-01-31',weekdays:[0,1,2,3,4,5,6],startTime:'10:00',endTime:'11:00',capacity:10,applicationStart:'2026-11-01T00:00',applicationEnd:'2026-12-31T23:59'};
const file=new File(['test'],'test.png',{type:'image/png'});
function fixture(){const map=new Map();let reject=false;const storage={getItem:key=>map.get(key)??null,setItem:(key,value)=>{if(reject)throw Error('disk full');map.set(key,value);}};const create=()=>createProgramStore({enabled:true,now,getCenters:()=>[center],persistence:createMockStorage(storage,'qa')});const store=create(),program=store.save(owner,values,file,null,'replace','original-image');return{store,program,create,map,reject:value=>{reject=value;}};}
test('display numbers use independent Korean-day counters and surviving numbers, never array order or UUID fragments',()=>{
 const date=now(),first=nextReservationNumber('C',date,{},[]);assert.equal(first.number,'C-20261117-0001');assert.equal(nextReservationNumber('F',date,first.counters,[]).number,'F-20261117-0001');
 const rows=[{displayNumber:'C-20261117-0042'},{displayNumber:'C-20261117-0001'}];assert.equal(nextReservationNumber('C',date,{},rows).number,'C-20261117-0043');assert.equal(nextReservationNumber('C',date,{},rows.reverse()).number,'C-20261117-0043');
 assert.equal(nextReservationNumber('C',new Date('2026-11-17T15:00:00Z'),first.counters,rows).number,'C-20261118-0001');
 assert.equal(reservationNumber({id:'enrollment-long-uuid'}),'번호 확인 중');assert.equal(reservationNumber({id:'dev-course-01',isLegacyFixture:true}),'번호 확인 중');
});
test('enrollment, facility and consultation numbers persist with their original IDs through reload, change and cancellation',()=>{
 const {store,program,create}=fixture(),course=store.apply(member,program.id);
 const resource=store.saveFacility(owner,{name:'가상 시설',centerId:'c',type:'체육관',description:'test',hourlyFee:1000,weekdays:[0,1,2,3,4,5,6],openTime:'09:00',closeTime:'21:00',slotMinutes:60,rules:'test'},file);
 const facility=store.reserveFacility(member,resource.id,{date:'2026-12-01',startTime:'10:00',endTime:'11:00'});
 const consultProgram=store.save(owner,{...values,name:'상담 프로그램',applicationType:'consultation'},file);
 const consultation=store.requestConsultation(member,consultProgram.id,{contact:'010-0000-0000',consultationMethod:'전화 상담',consent:true});
 assert.equal(course.displayNumber,'C-20261117-0001');assert.equal(facility.displayNumber,'F-20261117-0001');assert.equal(consultation.displayNumber,'S-20261117-0001');
 store.updateConsultation(owner,consultation.id,{status:'상담 완료'});const confirmed=store.confirmConsultation(member,consultation.id);assert.equal(confirmed.displayNumber,'C-20261117-0002');
 store.manage(member,{type:'edit-facility',id:facility.id,draft:{date:'2026-12-01',startTime:'12:00',endTime:'13:00'}});store.manage(member,{type:'cancel-facility',id:facility.id});store.manage(member,{type:'cancel-enrollment',id:course.id});
 const restored=create(),rows=restored.getMyReservations(member);for(const original of [course,facility,consultation,confirmed])assert.equal(rows.find(row=>row.id===original.id).displayNumber,original.displayNumber);
 assert.equal(restored.getProgram(program.id).imageId,'original-image');const next=restored.apply(member,program.id);assert.equal(next.displayNumber,'C-20261117-0003');
 assert.equal(restored.getMyConsultations(member)[0].confirmedApplicationId,confirmed.id);
});
test('failed persistence rolls back number counter and record together; stale writers cannot commit duplicate numbers',()=>{
 const {store,program,create,reject,map}=fixture(),stale=create(),before=map.get('qa');reject(true);assert.throws(()=>store.apply(member,program.id));assert.equal(map.get('qa'),before);assert.equal(store.getSnapshot().numberCounters['C-20261117'],undefined);reject(false);
 const first=store.apply(member,program.id);assert.equal(first.displayNumber,'C-20261117-0001');assert.throws(()=>stale.apply({...member,id:'other'},program.id));assert.equal(stale.getMyDashboard({...member,id:'other'}).enrollments.length,0);
 const second=create().apply({...member,id:'other'},program.id);assert.equal(second.displayNumber,'C-20261117-0002');assert.equal(JSON.parse(map.get('qa')).enrollments[0].id,first.id);
});
test('loading old records migrates missing numbers once while preserving original identity and images',()=>{
 const {store,program,create,map}=fixture(),row=store.apply(member,program.id),payload=JSON.parse(map.get('qa'));delete payload.numberCounters;delete payload.enrollments[0].displayNumber;payload.preservedExtension={note:'kept'};map.set('qa',JSON.stringify(payload));const before=map.get('qa'),restored=create();
 assert.notEqual(map.get('qa'),before);assert.deepEqual(JSON.parse(map.get('qa')).preservedExtension,{note:'kept'});assert.equal(restored.getMyReservations(member)[0].id,row.id);assert.equal(reservationNumber(restored.getMyReservations(member)[0]),'C-20261117-0001');assert.equal(restored.getProgram(program.id).imageId,'original-image');const migrated=map.get('qa');create();assert.equal(map.get('qa'),migrated);
});
