import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPin, isValidPinFormat, verifyPin } from './security';
import { buildBackupPayload, mergeDocuments, parseBackupJson } from './backup';
import type { VaultDocument } from '../types';

const sampleDoc: VaultDocument = {
  id: 'doc-1',
  name: 'Indian Passport',
  category: 'Official IDs',
  expiryDate: '2028-05-14',
  reminders: { days30: true, days7: true, days1: true, backup7Day: false },
  checklist: [{ id: 'c1', label: 'Apply on Passport Seva', done: true }],
  createdAt: '2026-12-26T00:00:00.000Z',
};

test('isValidPinFormat accepts exactly 4 digits', () => {
  assert.equal(isValidPinFormat('1234'), true);
  assert.equal(isValidPinFormat('0000'), true);
  assert.equal(isValidPinFormat('123'), false);
  assert.equal(isValidPinFormat('12345'), false);
  assert.equal(isValidPinFormat('12a4'), false);
});

test('hashPin and verifyPin validate salted SHA-256 hashes', async () => {
  const salt = 'abcdef0123456789';
  const pinHash = await hashPin('4829', salt);
  assert.notEqual(pinHash, '4829');
  assert.equal(
    await verifyPin('4829', {
      enabled: true,
      pinHash,
      pinSalt: salt,
      biometricsEnabled: false,
      lockOnBackground: true,
    }),
    true
  );
  assert.equal(
    await verifyPin('1111', {
      enabled: true,
      pinHash,
      pinSalt: salt,
      biometricsEnabled: false,
      lockOnBackground: true,
    }),
    false
  );
});

test('buildBackupPayload and parseBackupJson round-trip cleanly', () => {
  const payload = buildBackupPayload({
    documents: [sampleDoc],
    starterCleared: true,
    notificationsEnabled: true,
    now: new Date('2026-12-26T10:00:00.000Z'),
  });
  assert.equal(payload.format, 'docutrack-vault-backup');
  assert.equal(payload.data.documents.length, 1);

  const parsed = parseBackupJson(JSON.stringify(payload));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.payload.data.documents[0].name, 'Indian Passport');
    assert.equal(parsed.payload.data.documents[0].checklist[0].done, true);
    assert.equal(parsed.payload.data.starterCleared, true);
    assert.equal(parsed.payload.data.notificationsEnabled, true);
  }
});

test('parseBackupJson rejects malformed JSON and invalid document dates', () => {
  assert.equal(parseBackupJson('{bad json').ok, false);
  assert.equal(parseBackupJson('{"foo":"bar"}').ok, false);
  const badDate = JSON.stringify({
    format: 'docutrack-vault-backup',
    version: 1,
    data: {
      documents: [{ id: 'x', name: 'Passport', category: 'Official IDs', expiryDate: '2026-02-30' }],
    },
  });
  assert.equal(parseBackupJson(badDate).ok, false);
});

test('mergeDocuments updates matching IDs and appends new documents', () => {
  const updated: VaultDocument = { ...sampleDoc, name: 'Updated Passport' };
  const added: VaultDocument = {
    ...sampleDoc,
    id: 'doc-2',
    name: 'Metro Card',
    category: 'Cards',
  };
  const merged = mergeDocuments([sampleDoc], [updated, added]);
  assert.equal(merged.length, 2);
  assert.equal(merged.find((d) => d.id === 'doc-1')?.name, 'Updated Passport');
  assert.equal(merged.find((d) => d.id === 'doc-2')?.name, 'Metro Card');
});
