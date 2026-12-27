import type { ChecklistItem, DocumentCategory, PortalLink } from '../types';

function makeChecklist(labels: string[], prefix: string): ChecklistItem[] {
  return labels.map((label, idx) => ({
    id: `${prefix}-${idx + 1}`,
    label,
    done: false,
  }));
}

export function getDefaultChecklist(name: string, category: DocumentCategory): ChecklistItem[] {
  const lower = name.toLowerCase();

  if (lower.includes('passport')) {
    return makeChecklist(
      [
        'Fill the Re-issue application on Passport Seva portal',
        'Keep original old passport and self-attested copies ready',
        'Carry current address and identity proof (Aadhaar / Voter ID)',
        'Pay renewal fee online and book PSK / POPSK appointment',
        'Attend biometrics slot and track police verification status',
      ],
      'passport'
    );
  }

  if (lower.includes('driving') || lower.includes('licence') || lower.includes('license') || /\bdl\b/.test(lower)) {
    return makeChecklist(
      [
        'Verify your DL number and DOB on Parivahan Sewa',
        'Complete Form 1 self-declaration (Form 1A medical if age 40+)',
        'Upload recent passport photo, signature, and address proof',
        'Pay the online renewal fee and save the payment receipt',
        'Download renewed digital DL into DigiLocker or mParivahan',
      ],
      'dl'
    );
  }

  if (lower.includes('metro') || lower.includes('smart card') || lower.includes('transit') || lower.includes('pass')) {
    return makeChecklist(
      [
        'Check remaining balance and active trip validity on the card',
        'Top up or renew via the official transit app or station counter',
        'Carry the physical card for chip check or replacement if expired',
        'Keep the recharge/renewal receipt and confirm gate tap works',
      ],
      'metro'
    );
  }

  if (category === 'Insurance') {
    return makeChecklist(
      [
        'Review policy coverage, IDV/sum insured, and No Claim Bonus',
        'Compare renewal premium and verify nominee details',
        'Complete payment before expiry to avoid a break in cover',
        'Download the updated policy PDF and save a copy in DigiLocker',
      ],
      'insurance'
    );
  }

  if (category === 'Academic') {
    return makeChecklist(
      [
        'Check semester fee clearance and library no-dues status',
        'Upload a fresh photo on the institute student portal if required',
        'Submit renewal request to the academic office or department desk',
        'Collect the revalidated ID card or download the updated e-ID',
      ],
      'academic'
    );
  }

  if (category === 'Cards') {
    return makeChecklist(
      [
        'Verify card issuer renewal terms and any linked auto-debits',
        'Check delivery address registered with the issuing provider',
        'Request renewal/replacement via the official app or counter',
        'Activate the renewed card and update saved validity date here',
      ],
      'card'
    );
  }

  return makeChecklist(
    [
      'Check renewal eligibility and deadline on the official portal',
      'Gather supporting KYC documents (address & identity proof)',
      'Submit renewal form and save the acknowledgement number',
      'Download the renewed e-copy to DigiLocker once approved',
    ],
    'official'
  );
}

export function getOfficialPortals(name: string, category: DocumentCategory): PortalLink[] {
  const lower = name.toLowerCase();

  if (lower.includes('passport')) {
    return [
      {
        label: 'Passport Seva',
        url: 'https://www.passportindia.gov.in/',
        description: 'Official MEA portal for Indian passport re-issue',
      },
      {
        label: 'DigiLocker',
        url: 'https://www.digilocker.gov.in/',
        description: 'Store verified digital identity documents',
      },
    ];
  }

  if (lower.includes('driving') || lower.includes('licence') || lower.includes('license') || /\bdl\b/.test(lower)) {
    return [
      {
        label: 'Parivahan Sewa',
        url: 'https://parivahan.gov.in/',
        description: 'MoRTH portal for Driving Licence & RC renewals',
      },
      {
        label: 'DigiLocker',
        url: 'https://www.digilocker.gov.in/',
        description: 'Access legally valid digital DL',
      },
    ];
  }

  if (category === 'Official IDs') {
    return [
      {
        label: 'DigiLocker',
        url: 'https://www.digilocker.gov.in/',
        description: 'Fetch and verify official Indian IDs',
      },
      {
        label: 'Parivahan Sewa',
        url: 'https://parivahan.gov.in/',
        description: 'Transport IDs, DL & RC services',
      },
      {
        label: 'Passport Seva',
        url: 'https://www.passportindia.gov.in/',
        description: 'Passport renewal and appointments',
      },
    ];
  }

  return [
    {
      label: 'DigiLocker',
      url: 'https://www.digilocker.gov.in/',
      description: 'Back up official cards, policies, and academic records',
    },
  ];
}

export function resetChecklistItems(items: ChecklistItem[]): ChecklistItem[] {
  return items.map((item) => ({ ...item, done: false }));
}
