import test from 'node:test';
import assert from 'node:assert/strict';
import { validateResetEmail, validateNewPassword, readResetToken } from '../src/Utils/accountRecovery.js';
import { resolveRoute } from '../src/Services/routeUtils.js';
import { requestPasswordResetEmail, validatePasswordResetToken, resetPassword, startSocialLogin } from '../src/Services/accountRecoveryApi.js';
import { ApiNotConnectedError } from '../src/Services/apiConnection.js';

test('reset request validates only email format, never account existence', () => {
  assert.equal(validateResetEmail('member@example.invalid'), '');
  assert.equal(validateResetEmail(' member@example.invalid '), '');
  for(const email of ['', 'abc', 'name@', '@example.com', 'a b@example.com']) assert.ok(validateResetEmail(email));
});

test('new password validation enforces minimum length and matching confirmation', () => {
  assert.deepEqual(validateNewPassword('test-only-123', 'test-only-123'), {});
  assert.ok(validateNewPassword('short', 'short').password);
  assert.ok(validateNewPassword('test-only-123', '').confirmation);
  assert.ok(validateNewPassword('test-only-123', 'different-test').confirmation);
});

test('token extraction handles missing links, rejects ambiguous links and preserves opaque values', () => {
  assert.equal(readResetToken('#/reset-password'), '');
  assert.equal(readResetToken('#/reset-password?token='), '');
  assert.equal(readResetToken('#/reset-password?token=test-only%2Bopaque%3D'), 'test-only+opaque=');
  assert.throws(() => readResetToken('#/reset-password?token=a&token=b'));
});

test('reset routes do not put token values in route objects or change existing routes', () => {
  assert.deepEqual(resolveRoute('#/forgot-password'), { page:'forgot-password' });
  assert.deepEqual(resolveRoute('#/reset-password?token=test-only'), { page:'reset-password' });
  for(const page of ['login','signup','main','centers']) assert.deepEqual(resolveRoute('#/'+page), { page });
  assert.deepEqual(resolveRoute('#/location'), { page:'center-intro', tab:'location' });
});

test('unconnected recovery and social services never return fake success or session data', async () => {
  for(const service of [requestPasswordResetEmail,validatePasswordResetToken,resetPassword,startSocialLogin]) await assert.rejects(service({}),ApiNotConnectedError);
});
