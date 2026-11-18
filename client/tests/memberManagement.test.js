import test from 'node:test';
import assert from 'node:assert/strict';
import { enrollmentPermissions, facilityPermissions, applyMockManagement, validateReservationChange } from '../src/Utils/memberManagement.js';
import { mockEnrollments, mockFacilityReservations } from '../src/Data/MockMember.js';
const data = () => ({ enrollments: mockEnrollments.map(item => ({ ...item })), facilities: mockFacilityReservations.map(item => ({ ...item })) });
const today = '2026-11-14';
const valid = { date: '2026-11-25', startTime: '10:00', endTime: '11:00' };

test('enrollment cancellation retains rows and blocks duplicates and in-progress classes', () => {
  const initial = data();
  const result = applyMockManagement(initial, { type: 'cancel-enrollment', id: initial.enrollments[0].id }, today);
  assert.equal(result.enrollments.length, initial.enrollments.length);
  assert.equal(result.enrollments[0].status, '\uCDE8\uC18C \uC644\uB8CC');
  assert.notEqual(initial.enrollments[0].status, result.enrollments[0].status);
  assert.throws(() => applyMockManagement(result, { type: 'cancel-enrollment', id: result.enrollments[0].id }, today));
  assert.equal(enrollmentPermissions(initial.enrollments[1]).canCancel, false);
  assert.throws(() => applyMockManagement(initial, { type: 'cancel-enrollment', id: initial.enrollments[1].id }, today));
  assert.equal(enrollmentPermissions(initial.enrollments[2]).canCancel, true);
});

test('facility confirmed and pending permissions are distinguished', () => {
  assert.equal(facilityPermissions(mockFacilityReservations[0]).canEdit, true);
  assert.equal(facilityPermissions(mockFacilityReservations[1]).canEdit, false);
  assert.equal(facilityPermissions(mockFacilityReservations[1]).canCancel, true);
});

test('editing a confirmed reservation updates only the local date/time and preserves status', () => {
  const initial = data();
  const snapshot = JSON.stringify(initial);
  const result = applyMockManagement(initial, { type: 'edit-facility', id: initial.facilities[0].id, draft: valid }, today);
  assert.equal(result.facilities[0].date, valid.date);
  assert.equal(result.facilities[0].time, '10:00 ~ 11:00');
  assert.equal(result.facilities[0].status, initial.facilities[0].status);
  assert.equal(result.facilities[0].isSimulatedChange, true);
  assert.equal(JSON.stringify(initial), snapshot);
  assert.throws(() => applyMockManagement(initial, { type: 'edit-facility', id: initial.facilities[1].id, draft: valid }, today));
});

test('canceled facility rows remain visible and cannot be changed or canceled twice', () => {
  const initial = data();
  const result = applyMockManagement(initial, { type: 'cancel-facility', id: initial.facilities[0].id }, today);
  assert.equal(result.facilities.length, initial.facilities.length);
  assert.equal(result.facilities[0].status, '\uC608\uC57D \uCDE8\uC18C');
  assert.equal(facilityPermissions(result.facilities[0]).canCancel, false);
  assert.equal(facilityPermissions(result.facilities[0]).canEdit, false);
  assert.throws(() => applyMockManagement(result, { type: 'cancel-facility', id: result.facilities[0].id }, today));
  assert.throws(() => applyMockManagement(result, { type: 'edit-facility', id: result.facilities[0].id, draft: valid }, today));
});

test('invalid dates, past dates, invalid times and reversed/equal time ranges are rejected', () => {
  const item = mockFacilityReservations[0];
  assert.deepEqual(validateReservationChange(valid, item, today), {});
  for (const date of ['', '2026-02-30', '2026-11-13']) assert.ok(validateReservationChange({ ...valid, date }, item, today).date);
  assert.ok(validateReservationChange({ ...valid, startTime: '' }, item, today).startTime);
  for (const endTime of ['', '09:00', '10:00', '24:00']) assert.ok(validateReservationChange({ ...valid, endTime }, item, today).endTime);
  assert.deepEqual(validateReservationChange({ ...valid, date: today }, item, today), {});
});

test('availability windows are enforced only if explicitly defined in mock data', () => {
  const item = { ...mockFacilityReservations[0], availability: [{ date: valid.date, startTime: '09:00', endTime: '12:00' }] };
  assert.deepEqual(validateReservationChange(valid, item, today), {});
  assert.ok(validateReservationChange({ ...valid, endTime: '13:00' }, item, today).availability);
  assert.ok(validateReservationChange({ ...valid, date: '2026-11-26' }, item, today).availability);
  assert.ok(validateReservationChange(valid, { ...item, availability: [] }, today).availability);
});

test('unknown items and actions cannot mutate records', () => {
  assert.throws(() => applyMockManagement(data(), { type: 'cancel-enrollment', id: 'unknown' }, today));
  assert.throws(() => applyMockManagement(data(), { type: 'cancel-facility', id: 'unknown' }, today));
  assert.throws(() => applyMockManagement(data(), { type: 'unknown', id: mockFacilityReservations[0].id }, today));
});
