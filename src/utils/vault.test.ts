import test from 'node:test';
import assert from 'node:assert/strict';
import { getDefaultChecklist, getOfficialPortals, resetChecklistItems } from './renewals';
import { buildStarterDocuments, splitDraftDocuments } from './storage';
import { getExpiryInfo } from './dates';

test('getDefaultChecklist returns context-aware Indian steps', () => {
  const passportSteps = getDefaultChecklist('Indian Passport', 'Official IDs');
  assert.ok(passportSteps.some((s) => s.label.toLowerCase().includes('passport seva')));

  const dlSteps = getDefaultChecklist('Driving Licence', 'Official IDs');
  assert.ok(dlSteps.some((s) => s.label.toLowerCase().includes('parivahan')));

  const metroSteps = getDefaultChecklist('Kolkata Metro Smart Card', 'Cards');
  assert.ok(metroSteps.some((s) => s.label.toLowerCase().includes('station counter') || s.label.toLowerCase().includes('transit app')));
});

test('getOfficialPortals returns verified Indian government URLs', () => {
  const passportPortals = getOfficialPortals('Indian Passport', 'Official IDs');
  assert.ok(passportPortals.some((p) => p.url.includes('passportindia.gov.in')));

  const dlPortals = getOfficialPortals('Driving Licence', 'Official IDs');
  assert.ok(dlPortals.some((p) => p.url.includes('parivahan.gov.in')));

  const insurancePortals = getOfficialPortals('HDFC Health Insurance', 'Insurance');
  assert.ok(insurancePortals.some((p) => p.url.includes('digilocker.gov.in')));
});

test('resetChecklistItems clears checked state while preserving custom steps', () => {
  const items = [
    { id: '1', label: 'Step A', done: true },
    { id: '2', label: 'Custom step', done: true, isCustom: true },
  ];
  const reset = resetChecklistItems(items);
  assert.equal(reset.length, 2);
  assert.equal(reset[0].done, false);
  assert.equal(reset[1].done, false);
  assert.equal(reset[1].isCustom, true);
});

test('buildStarterDocuments seeds 3 realistic Indian items with distinct live statuses and no physical location field', () => {
  const base = new Date(2026, 11, 26);
  const starters = buildStarterDocuments(base);
  assert.equal(starters.length, 3);
  assert.deepEqual(
    starters.map((d) => d.name),
    ['Kolkata Metro Smart Card', 'Driving Licence', 'Indian Passport']
  );

  const statuses = starters.map((d) => getExpiryInfo(d.expiryDate, base).status);
  assert.deepEqual(statuses, ['urgent', 'soon', 'valid']);

  for (const doc of starters) {
    assert.equal('physicalLocation' in doc, false);
    assert.equal('folderSpot' in doc, false);
    assert.equal(doc.isStarter, true);
  }
});

test('splitDraftDocuments isolates missing-date drafts from Vault documents', () => {
  const base = new Date(2026, 11, 26);
  const starters = buildStarterDocuments(base);
  const draft = {
    ...starters[0],
    id: 'draft-blurry-1',
    name: 'Blurry Card',
    expiryDate: '',
    isUnverifiedDraft: true,
  };
  const { vaultDocs, draftDocs } = splitDraftDocuments([...starters, draft]);
  assert.equal(vaultDocs.length, 3);
  assert.equal(draftDocs.length, 1);
  assert.equal(draftDocs[0].id, 'draft-blurry-1');
  assert.equal(vaultDocs.some((d) => d.id === 'draft-blurry-1'), false);
});
