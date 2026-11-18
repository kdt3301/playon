import test from 'node:test';
import assert from 'node:assert/strict';
import { selectPrograms,programStatusLabel } from '../src/Utils/programCatalog.js';
import { enrollmentState,normalizeEnrollment } from '../src/Utils/enrollments.js';
import { createProgramStore } from '../src/Services/programStoreCore.js';
import { createMockStorage } from '../src/Services/mockStorage.js';
const programs=[
 {id:'a',name:'기초 수영',centerId:'anyang',centerName:'안양 스포츠센터',sport:'수영',fee:30000,createdAt:'2026-11-01T00:00:00Z',applicationEnd:'2026-11-20T18:00',applicantCount:2,lastApplicationAt:'2026-11-14T10:00:00Z'},
 {id:'b',name:'헬스 기초반',centerId:'anyang',centerName:'안양 스포츠센터',sport:'헬스',fee:20000,createdAt:'2026-11-03T00:00:00Z',applicationEnd:'2026-11-16T18:00',applicantCount:2,lastApplicationAt:'2026-11-14T11:00:00Z'},
 {id:'c',name:'기초 요가',centerId:'beomgye',centerName:'범계 요가스튜디오',sport:'요가',fee:20000,createdAt:'2026-11-03T00:00:00Z',applicationEnd:'2026-11-10T18:00',applicantCount:0,lastApplicationAt:''},
];
test('catalog searches program, center and sport with combined filters without changing shared rows',()=>{
 assert.deepEqual(selectPrograms(programs,{search:'기초수영'}).map(row=>row.id),['a']);
 assert.deepEqual(selectPrograms(programs,{search:'안양 헬스',centerId:'anyang',sport:'헬스'}).map(row=>row.id),['b']);
 assert.deepEqual(selectPrograms(programs,{search:'범계'}).map(row=>row.id),['c']);
 assert.equal(selectPrograms(programs,{centerId:'anyang',sport:'요가'}).length,0);
 assert.equal(selectPrograms(programs,{search:'없는 프로그램'}).length,0);
 assert.deepEqual(programs.map(row=>row.id),['a','b','c']);
});
test('all four sort modes use stable ties, and expired deadlines follow upcoming deadlines',()=>{
 assert.deepEqual(selectPrograms(programs,{sort:'popular'}).map(row=>row.id),['b','a','c']);
 assert.deepEqual(selectPrograms(programs,{sort:'newest'}).map(row=>row.id),['b','c','a']);
 assert.deepEqual(selectPrograms(programs,{sort:'fee'}).map(row=>row.id),['b','c','a']);
 assert.deepEqual(selectPrograms(programs,{sort:'deadline'},Date.parse('2026-11-15T00:00:00Z')).map(row=>row.id),['b','a','c']);
});
test('public recruiting labels distinguish open, closed, full, ended and not-yet-open programs',()=>{
 assert.equal(programStatusLabel({canApply:true,applicationStatus:'신청 가능'}),'모집 중');
 for(const applicationStatus of ['모집 마감','정원 마감','운영 종료','모집 예정'])assert.equal(programStatusLabel({canApply:false,applicationStatus}),applicationStatus);
});
test('canonical enrollment states adapt legacy labels without changing in-progress cancellation policy',()=>{
 assert.equal(enrollmentState({status:'신청 완료 (예시)'}),'APPLIED');
 assert.equal(enrollmentState({status:'취소 완료',enrollmentStatus:'APPLIED'}),'CANCELLED');
 assert.equal(normalizeEnrollment({status:'APPLIED'}).status,'신청 완료');
 assert.equal(normalizeEnrollment({status:'수강 중 (예시)'}).status,'수강 중 (예시)');
 assert.equal(enrollmentState({status:'실패'}),null);
});
test('TOP 3 and APPLIED/CANCELLED codes are shared, recomputed and restored after refresh',()=>{
 const owner={id:'owner',role:'CENTER_OPERATOR',isMock:true},member={id:'member',role:'USER',isMock:true};
 const centers=[{id:'center',binding:'center-binding',name:'테스트 센터',ownerId:owner.id,approvalStatus:'APPROVED',sports:['수영']}];
 const storage=new Map(),persistence=createMockStorage({getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)},'programs');
 const make=()=>createProgramStore({enabled:true,getCenters:()=>centers,persistence,now:()=>new Date('2026-11-15T00:00:00Z'),createImage:()=> 'blob:test'});
 const store=make(),values={name:'테스트 프로그램',centerId:'center',sport:'수영',description:'테스트',fee:10000,startDate:'2026-11-20',endDate:'2026-12-20',weekdays:[1],startTime:'10:00',endTime:'11:00',capacity:2,applicationStart:'2026-11-01T00:00',applicationEnd:'2026-11-19T23:59'};
 const rows=Array.from({length:4},(_,index)=>store.save(owner,{...values,name:`프로그램 ${index}`},{name:'test.png',type:'image/png',size:100}));
 assert.equal(store.getPopular().length,3);assert.deepEqual(store.getPopular().map(row=>row.rank),[1,2,3]);
 const applied=store.apply(member,rows[3].id);assert.equal(applied.enrollmentStatus,'APPLIED');assert.equal(store.getPopular()[0].id,rows[3].id);
 store.manage(member,{type:'cancel-enrollment',id:applied.id});
 const restored=make(),record=restored.getMyDashboard(member).enrollments[0];assert.equal(record.enrollmentStatus,'CANCELLED');assert.equal(record.status,'취소 완료');
 assert.equal(restored.getMyReservations(member)[0].enrollmentStatus,'CANCELLED');assert.ok(restored.getPopular().every(row=>row.applicantCount===0));
});
