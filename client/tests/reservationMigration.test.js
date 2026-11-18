import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateReservationNumbers } from '../src/Utils/reservationMigration.js';
test('migration preserves issued/cancelled numbers, uses creation day and safely allocates permanent undated L numbers',()=>{
 const records={enrollments:[{id:'issued',displayNumber:'C-20261116-0008',appliedAt:'2026-11-16',status:'취소 완료'},{id:'old',appliedAt:'2026-11-16T12:00:00Z',status:'신청 완료'}],facilities:[{id:'no-creation',date:'2030-01-01',status:'예약 취소',facilityId:'kept'},{id:'f',appliedAt:'2026-11-15T16:00:00Z'}],consultations:[{id:'s',createdAt:'2026-11-16T01:00:00Z'}],numberCounters:{'C-20261116':10}};
 const next=migrateReservationNumbers(records);assert.equal(next.enrollments[0].displayNumber,'C-20261116-0008');assert.equal(next.enrollments[1].displayNumber,'C-20261116-0011');assert.equal(next.facilities[0].displayNumber,'F-L-0001');assert.equal(next.facilities[1].displayNumber,'F-20261116-0001');assert.equal(next.consultations[0].displayNumber,'S-20261116-0001');assert.equal(next.facilities[0].date,'2030-01-01');assert.equal(next.facilities[0].facilityId,'kept');assert.equal(records.facilities[0].displayNumber,undefined);const reloaded=migrateReservationNumbers(next);assert.equal(reloaded.changed,false);assert.deepEqual(reloaded.facilities,next.facilities);
});
test('invalid or timezone-less dates never borrow event/today dates; duplicate issued numbers stop migration',()=>{
 const next=migrateReservationNumbers({enrollments:[{id:'a',appliedAt:'2026-02-30'},{id:'b',appliedAt:'2026-11-16T12:00:00'}],facilities:[],consultations:[]});assert.deepEqual(next.enrollments.map(r=>r.displayNumber),['C-L-0001','C-L-0002']);assert.throws(()=>migrateReservationNumbers({enrollments:[{id:'a',displayNumber:'C-20261116-0001'},{id:'b',displayNumber:'C-20261116-0001'}],facilities:[],consultations:[]}));
});
