import test from 'node:test';
import assert from 'node:assert/strict';
import { createProgramStore } from '../src/Services/programStoreCore.js';
import { validateProgram,comparePopular } from '../src/Utils/programs.js';
import { createMockStorage } from '../src/Services/mockStorage.js';
import { reservationPreview } from '../src/Utils/reservationPreview.js';
const operator={id:'operator-1',role:'CENTER_OPERATOR',isMock:true},otherOperator={...operator,id:'operator-2'};
const member={id:'member-1',role:'USER',isMock:true},second={...member,id:'member-2'};
const image={name:'test.png',type:'image/png',size:100};
const values={name:'수영 프로그램',centerId:'center-1',sport:'수영',description:'개발용 프로그램',fee:'30000',startDate:'2026-11-20',endDate:'2026-12-20',weekdays:[1,3],startTime:'10:00',endTime:'11:00',capacity:'2',applicationStart:'2026-11-01T00:00',applicationEnd:'2026-11-19T23:59'};
function fixture(extra={}){let instant=new Date('2026-11-15T00:00:00Z');const centers=[{id:'center-1',name:'가상 센터',binding:'binding-1',ownerId:operator.id,approvalStatus:'APPROVED',sports:['수영']},{id:'center-2',name:'다른 가상 센터',binding:'binding-2',ownerId:otherOperator.id,approvalStatus:'APPROVED',sports:['수영']}];let counter=0;const released=[];const store=createProgramStore({enabled:true,getCenters:()=>centers,now:()=>instant,createImage:()=>`blob:test-${++counter}`,releaseImage:url=>released.push(url),...extra});return{store,centers,released,advance:value=>{instant=new Date(value);}};}
test('only approved center owners can create, edit, delete and inspect applicants',()=>{
 const {store,centers}=fixture();assert.throws(()=>store.save(otherOperator,values,image));assert.throws(()=>store.save({...operator,isMock:false},values,image));
 centers[0].approvalStatus='PENDING';assert.throws(()=>store.save(operator,values,image));centers[0].approvalStatus='APPROVED';
 const program=store.save(operator,values,image);assert.equal(program.centerId,'center-1');assert.equal(program.imageUrl,'blob:test-1');
 assert.throws(()=>store.save(otherOperator,{...values,name:'hijack'},null,program.id));assert.throws(()=>store.remove(otherOperator,program.id));assert.throws(()=>store.getApplicants(otherOperator,program.id));
 assert.throws(()=>store.save(operator,{...values,centerId:'center-2'},null,program.id));assert.equal(store.getProgram(program.id).name,values.name);
});
test('program enrollment is shared with my page and home; capacity and duplicate requests are blocked',()=>{
 const {store}=fixture();const program=store.save(operator,values,image);let updates=0;store.subscribe(()=>updates++);
 const enrollment=store.apply(member,program.id);assert.equal(store.getMyDashboard(member).enrollments[0].id,enrollment.id);assert.equal(store.getMyReservations(member)[0].id,enrollment.id);
 assert.equal(store.getPopular()[0].applicantCount,1);assert.equal(store.getProgram(program.id).remainingSeats,1);
 assert.throws(()=>store.apply(member,program.id));store.apply(second,program.id);
 assert.equal(store.getProgram(program.id).canApply,false);assert.throws(()=>store.apply({...member,id:'member-3'},program.id));
 assert.throws(()=>store.manage(second,{type:'cancel-enrollment',id:enrollment.id}));
 store.manage(member,{type:'cancel-enrollment',id:enrollment.id});assert.equal(store.getProgram(program.id).applicantCount,1);assert.equal(store.getMyReservations(member)[0].status,'취소 완료');
 assert.throws(()=>store.manage(member,{type:'cancel-enrollment',id:enrollment.id}));store.apply(member,program.id);assert.equal(store.getProgram(program.id).applicantCount,2);assert.equal(updates,4);
});
test('popularity uses valid applicant count, latest valid application then stable ID ordering',()=>{
 const {store,advance}=fixture();const first=store.save(operator,{...values,name:'first',capacity:'4'},image),next=store.save(operator,{...values,name:'next',capacity:'4'},image);
 const a=store.apply(member,first.id);advance('2026-11-15T01:00:00Z');const b=store.apply(member,next.id);assert.equal(store.getPopular()[0].id,next.id);
 store.apply(second,first.id);assert.equal(store.getPopular()[0].id,first.id);
 store.manage(member,{type:'cancel-enrollment',id:a.id});store.manage(member,{type:'cancel-enrollment',id:b.id});assert.equal(store.getPopular().find(row=>row.id===next.id).applicantCount,0);
 const ranked=[{id:'b',applicantCount:2,lastApplicationAt:'same'},{id:'a',applicantCount:2,lastApplicationAt:'same'}].sort(comparePopular);assert.equal(ranked[0].id,'a');
});
test('program editing cannot lower capacity below enrolled count; deletion and suspension retain my records',()=>{
 const {store,centers}=fixture();const program=store.save(operator,values,image);store.apply(member,program.id);store.apply(second,program.id);
 assert.throws(()=>store.save(operator,{...values,capacity:'1'},null,program.id));
 store.save(operator,{...values,name:'updated'},null,program.id);assert.equal(store.getMyDashboard(member).enrollments[0].programName,'updated');
 centers[0].approvalStatus='SUSPENDED';assert.equal(store.getPrograms().length,0);assert.throws(()=>store.getApplicants(operator,program.id));assert.equal(store.getMyDashboard(member).enrollments.length,1);
 centers[0].approvalStatus='APPROVED';store.remove(operator,program.id);assert.equal(store.getPrograms().length,0);assert.equal(store.getMyDashboard(member).enrollments.length,1);assert.equal(store.getApplicants(operator,program.id).length,2);
});
test('center registration ID reuse does not transfer old programs or applicant data to another owner',()=>{
 const {store,centers}=fixture();const program=store.save(operator,values,image);store.apply(member,program.id);
 centers[0].ownerId=otherOperator.id;centers[0].binding='new-registration';assert.equal(store.getPrograms().length,0);assert.equal(store.getOwnedPrograms(otherOperator).length,0);assert.throws(()=>store.getApplicants(otherOperator,program.id));
});
test('facility edits and cancellations use existing policies and update home without removing records',()=>{
 const {store}=fixture({seedFacilities:[{id:'facility-1',memberId:member.id,facilityName:'가상 체육관',centerName:'가상 센터',date:'2026-11-21',time:'10:00 ~ 11:00',status:'예약 확정 (예시)'}]});
 store.manage(member,{type:'edit-facility',id:'facility-1',draft:{date:'2026-11-22',startTime:'12:00',endTime:'13:00'}});assert.equal(store.getMyReservations(member)[0].date,'2026-11-22');
 store.manage(member,{type:'cancel-facility',id:'facility-1'});assert.equal(store.getMyDashboard(member).facilities[0].status,'예약 취소');assert.equal(store.getMyReservations(member).length,1);
 assert.throws(()=>store.manage(member,{type:'cancel-facility',id:'facility-1'}));assert.equal(store.getMyDashboard(second).facilities.length,0);
});
test('program metadata and applications restore after refresh; binary images and authentication are not persisted',()=>{
 const map=new Map(),disk={getItem:key=>map.get(key)||null,setItem:(key,value)=>map.set(key,value)},persistence=createMockStorage(disk,'programs');
 const {store}=fixture({persistence});const program=store.save(operator,values,image);const row=store.apply(member,program.id);store.manage(member,{type:'cancel-enrollment',id:row.id});
 const raw=map.get('programs');assert.equal(raw.includes('blob:'),false);assert.equal(raw.includes('base64'),false);
 const restored=fixture({persistence}).store;assert.equal(restored.getPrograms()[0].imageUrl,null);assert.equal(restored.getMyDashboard(member).enrollments[0].status,'취소 완료');assert.equal(restored.getPopular()[0].applicantCount,0);
});
test('validation checks images, real dates, fees, clocks, weekdays and registration windows',()=>{
 assert.deepEqual(validateProgram(values,image),{});
 for(const change of [{fee:'-1'},{capacity:'0'},{startDate:'2026-02-30'},{endTime:'09:00'},{weekdays:[]},{applicationEnd:'2026-10-01T00:00'}])assert.ok(Object.keys(validateProgram({...values,...change},image)).length);
 assert.ok(validateProgram(values,{...image,size:6*1024*1024}).image);assert.ok(validateProgram(values,{...image,type:'image/svg+xml'}).image);assert.ok(validateProgram(values,null).image);
 const {store,advance}=fixture();const program=store.save(operator,values,image);advance('2026-11-30T00:00:00Z');assert.throws(()=>store.apply(member,program.id));
 const off=fixture({enabled:false}).store;assert.throws(()=>off.save(operator,values,image));assert.throws(()=>off.apply(member,'missing'));
});
test('home preview preserves recent updates and includes courses and facilities within three rows',()=>{
 const rows=[{id:'new',kind:'수강'},{id:'next',kind:'수강'},{id:'old',kind:'수강'},{id:'facility',kind:'대관'}];
 assert.deepEqual(reservationPreview(rows).map(row=>row.id),['new','next','facility']);assert.equal(rows.length,4);
});
