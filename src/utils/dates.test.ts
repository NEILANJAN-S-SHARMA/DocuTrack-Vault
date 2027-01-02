import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysIso,
  canSaveScannedForm,
  canSaveUnverifiedDraft,
  getActiveAlertTrigger,
  getDaysRemaining,
  getDocumentAlertTrigger,
  getDocumentExpiryInfo,
  getExpiryInfo,
  getExpiryStatus,
  isUnverifiedDraft,
  parseIsoDate,
  sortByNearestExpiry,
  toLocalIsoDate,
} from './dates';
import type { VaultDocument } from '../types';

const fixedNow = new Date(2026, 11, 26); // 26 Dec 2026 local

test('parseIsoDate validates real calendar dates and rejects invalid ones', () => {
  assert.ok(parseIsoDate('2026-12-31'));
  assert.equal(parseIsoDate('2026-02-30'), null);
  assert.equal(parseIsoDate('2026-13-01'), null);
  assert.equal(parseIsoDate('not-a-date'), null);
  assert.equal(parseIsoDate(''), null);
});

test('toLocalIsoDate and addDaysIso calculate accurate local offsets', () => {
  assert.equal(toLocalIsoDate(fixedNow), '2026-12-26');
  assert.equal(addDaysIso(5, fixedNow), '2026-12-31');
  assert.equal(addDaysIso(6, fixedNow), '2027-01-01');
  assert.equal(addDaysIso(-3, fixedNow), '2026-12-23');
});

test('getExpiryInfo computes live labels and statuses across urgency bands', () => {
  const expired = getExpiryInfo('2026-12-23', fixedNow);
  assert.equal(expired.daysRemaining, -3);
  assert.equal(expired.status, 'expired');
  assert.equal(expired.label, 'Expired 3 days ago');
  assert.equal(expired.needsAttention, true);

  const yesterday = getExpiryInfo('2026-12-25', fixedNow);
  assert.equal(yesterday.label, 'Expired yesterday');

  const today = getExpiryInfo('2026-12-26', fixedNow);
  assert.equal(today.status, 'urgent');
  assert.equal(today.label, 'Expires today');
  assert.equal(today.needsAttention, true);

  const oneDay = getExpiryInfo('2026-12-27', fixedNow);
  assert.equal(oneDay.status, 'urgent');
  assert.equal(oneDay.label, 'Expires in 1 day');

  const sevenDays = getExpiryInfo('2027-01-02', fixedNow);
  assert.equal(sevenDays.status, 'urgent');
  assert.equal(sevenDays.needsAttention, true);

  const twentyTwoDays = getExpiryInfo('2027-01-17', fixedNow);
  assert.equal(twentyTwoDays.status, 'soon');
  assert.equal(twentyTwoDays.label, 'Expires in 22 days');
  assert.equal(twentyTwoDays.needsAttention, true);

  const valid = getExpiryInfo('2027-08-31', fixedNow);
  assert.equal(valid.status, 'valid');
  assert.equal(valid.needsAttention, false);
});

test('getExpiryStatus boundary checks', () => {
  assert.equal(getExpiryStatus(-1), 'expired');
  assert.equal(getExpiryStatus(0), 'urgent');
  assert.equal(getExpiryStatus(7), 'urgent');
  assert.equal(getExpiryStatus(8), 'soon');
  assert.equal(getExpiryStatus(30), 'soon');
  assert.equal(getExpiryStatus(31), 'valid');
});

test('getDaysRemaining matches expected delta', () => {
  assert.equal(getDaysRemaining('2026-12-31', fixedNow), 5);
});

test('sortByNearestExpiry orders expired and urgent items first ascending', () => {
  const mk = (id: string, name: string, expiryDate: string): VaultDocument => ({
    id,
    name,
    category: 'Official IDs',
    expiryDate,
    reminders: { days30: true, days7: true, days1: true, backup7Day: false },
    checklist: [],
    createdAt: '',
  });
  const sorted = sortByNearestExpiry(
    [
      mk('1', 'Passport', '2027-08-31'),
      mk('2', 'Licence', '2027-01-15'),
      mk('3', 'Expired Card', '2026-12-20'),
      mk('4', 'Metro Card', '2026-12-31'),
    ],
    fixedNow
  );
  assert.deepEqual(
    sorted.map((d) => d.id),
    ['3', '4', '2', '1']
  );
});

test('getActiveAlertTrigger respects per-document reminder settings', () => {
  assert.equal(
    getActiveAlertTrigger({ days30: false, days7: false, days1: false, backup7Day: false }, 5).active,
    false
  );
  assert.equal(
    getActiveAlertTrigger({ days30: false, days7: false, days1: false, backup7Day: true }, 6).active,
    true
  );
  assert.equal(
    getActiveAlertTrigger({ days30: true, days7: false, days1: false, backup7Day: false }, 20).active,
    true
  );
  assert.equal(
    getActiveAlertTrigger({ days30: true, days7: false, days1: false, backup7Day: false }, 45).active,
    false
  );
  assert.equal(
    getActiveAlertTrigger({ days30: false, days7: false, days1: false, backup7Day: false }, -2).active,
    true
  );
});

test('canSaveScannedForm blocks unverified low-confidence saves and invalid dates', () => {
  assert.equal(
    canSaveScannedForm({ name: '', expiryDate: '2027-01-01', requiresVerification: false, userConfirmed: false }).valid,
    false
  );
  assert.equal(
    canSaveScannedForm({ name: 'PAN', expiryDate: '', requiresVerification: true, userConfirmed: true }).valid,
    false
  );
  assert.equal(
    canSaveScannedForm({ name: 'Metro Card', expiryDate: '2027-01-10', requiresVerification: true, userConfirmed: false }).valid,
    false
  );
  assert.equal(
    canSaveScannedForm({ name: 'Metro Card', expiryDate: '2027-01-10', requiresVerification: true, userConfirmed: true }).valid,
    true
  );
});

test('unverified draft helpers treat missing-date drafts safely across status, alerts, and validation', () => {
  const draftDoc: VaultDocument = {
    id: 'draft-1',
    name: 'Blurry Insurance Card',
    category: 'Insurance',
    owner: 'Dad',
    expiryDate: '',
    reminders: { days30: true, days7: true, days1: true, backup7Day: true },
    checklist: [],
    createdAt: '',
    isUnverifiedDraft: true,
  };

  assert.equal(isUnverifiedDraft(draftDoc), true);
  assert.equal(isUnverifiedDraft({ ...draftDoc, expiryDate: '2027-06-01' }), false);

  const info = getDocumentExpiryInfo(draftDoc, fixedNow);
  assert.equal(info.status, 'draft');
  assert.equal(info.label, 'Unverified Draft');
  assert.equal(info.needsAttention, true);

  assert.equal(getDocumentAlertTrigger(draftDoc, fixedNow).active, true);
  assert.equal(
    getDocumentAlertTrigger(
      { ...draftDoc, reminders: { ...draftDoc.reminders, backup7Day: false } },
      fixedNow
    ).active,
    false
  );

  assert.equal(
    canSaveUnverifiedDraft({ name: 'Blurry Card', needsVerification: true, backup7Day: true }).valid,
    true
  );
  assert.equal(
    canSaveUnverifiedDraft({ name: 'Blurry Card', needsVerification: true, backup7Day: false }).valid,
    false
  );
  assert.equal(
    canSaveUnverifiedDraft({ name: '   ', needsVerification: true, backup7Day: true }).valid,
    false
  );
  assert.equal(
    canSaveUnverifiedDraft({ name: 'Clear Card', needsVerification: false, backup7Day: false }).valid,
    true
  );

  const sorted = sortByNearestExpiry(
    [
      { ...draftDoc, id: 'valid', name: 'Valid', expiryDate: '2027-08-31', isUnverifiedDraft: false },
      draftDoc,
      { ...draftDoc, id: 'urgent', name: 'Urgent', expiryDate: '2026-12-30', isUnverifiedDraft: false },
      { ...draftDoc, id: 'soon', name: 'Soon', expiryDate: '2027-01-15', isUnverifiedDraft: false },
    ],
    fixedNow
  );
  assert.deepEqual(
    sorted.map((d) => d.id),
    ['urgent', 'draft-1', 'soon', 'valid']
  );
});
