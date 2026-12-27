import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canSubmitAuthForm,
  isValidEmail,
  mapFirebaseAuthError,
  sanitizeDisplayName,
  validateDisplayName,
  validateEmail,
  validatePassword,
} from './authValidation';

test('validateEmail shows live error message for partial or invalid emails', () => {
  assert.equal(validateEmail(''), null);
  assert.equal(validateEmail('da'), "That email doesn't look right");
  assert.equal(validateEmail('dailyflutter@'), "That email doesn't look right");
  assert.equal(validateEmail('dailyflutter@gmail.com'), null);
  assert.equal(isValidEmail('dailyflutter@gmail.com'), true);
  assert.equal(isValidEmail('not-an-email'), false);
});

test('validatePassword enforces at least 8 characters', () => {
  assert.equal(validatePassword(''), null);
  assert.equal(validatePassword('1234567'), 'Use at least 8 characters');
  assert.equal(validatePassword('12345678'), null);
});

test('canSubmitAuthForm checks login, signup, and forgot password modes', () => {
  assert.equal(
    canSubmitAuthForm({ mode: 'login', email: 'user@example.com', password: 'short' }),
    false
  );
  assert.equal(
    canSubmitAuthForm({ mode: 'login', email: 'user@example.com', password: 'password123' }),
    true
  );
  assert.equal(
    canSubmitAuthForm({ mode: 'forgot', email: 'user@example.com', password: '' }),
    true
  );
  assert.equal(
    canSubmitAuthForm({
      mode: 'signup',
      email: 'user@example.com',
      password: 'password123',
      displayName: 'Aarav',
    }),
    true
  );
});

test('displayName validation and truncation obey blueprint max length', () => {
  const longName = 'A'.repeat(150);
  assert.ok(validateDisplayName(longName));
  assert.equal(sanitizeDisplayName(longName).length, 120);
});

test('mapFirebaseAuthError produces clear messages for common Firebase codes', () => {
  assert.ok(
    mapFirebaseAuthError({ code: 'auth/operation-not-allowed' }).includes('Firebase Console')
  );
  assert.ok(
    mapFirebaseAuthError({ code: 'auth/invalid-credential' }).includes('Incorrect email or password')
  );
});
