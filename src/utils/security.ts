export const SECURITY_KEY = 'docutrack_vault_security_v1';

export interface SecurityConfig {
  enabled: boolean;
  pinHash: string;
  pinSalt: string;
  biometricsEnabled: boolean;
  credentialId?: string; // base64url encoded WebAuthn credential ID
  lockOnBackground: boolean;
}

const DEFAULT_SECURITY: SecurityConfig = {
  enabled: false,
  pinHash: '',
  pinSalt: '',
  biometricsEnabled: false,
  lockOnBackground: true,
};

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export function generateSalt(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function bytesToHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function bufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const padded = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const input = `${salt}:${pin}:docutrack-vault-v1`;
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', data);
    return bytesToHex(digest);
  }
  // Minimal deterministic fallback if crypto.subtle is unavailable (non-secure context)
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export async function verifyPin(pin: string, config: SecurityConfig): Promise<boolean> {
  if (!config.pinHash || !config.pinSalt || !isValidPinFormat(pin)) return false;
  const candidate = await hashPin(pin, config.pinSalt);
  return candidate === config.pinHash;
}

export function loadSecurityConfig(): SecurityConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_SECURITY };
  try {
    const raw = window.localStorage.getItem(SECURITY_KEY);
    if (!raw) return { ...DEFAULT_SECURITY };
    const parsed = JSON.parse(raw) as Partial<SecurityConfig>;
    const enabled = Boolean(parsed.enabled && parsed.pinHash && parsed.pinSalt);
    return {
      enabled,
      pinHash: typeof parsed.pinHash === 'string' ? parsed.pinHash : '',
      pinSalt: typeof parsed.pinSalt === 'string' ? parsed.pinSalt : '',
      biometricsEnabled: Boolean(parsed.biometricsEnabled && parsed.credentialId),
      credentialId: typeof parsed.credentialId === 'string' ? parsed.credentialId : undefined,
      lockOnBackground: parsed.lockOnBackground !== false,
    };
  } catch {
    return { ...DEFAULT_SECURITY };
  }
}

export function saveSecurityConfig(config: SecurityConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SECURITY_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function isWebAuthnSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.credentials?.create === 'function' &&
    typeof navigator.credentials?.get === 'function'
  );
}

export async function isPlatformAuthenticatorAvailable(): Promise<boolean> {
  if (!isWebAuthnSupported()) return false;
  try {
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export async function registerBiometricCredential(): Promise<{
  ok: boolean;
  credentialId?: string;
  error?: string;
}> {
  if (!isWebAuthnSupported()) {
    return {
      ok: false,
      error: 'Biometric unlock is not supported in this browser. You can still use your 4-digit PIN.',
    };
  }

  try {
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    const userId = new Uint8Array(16);
    crypto.getRandomValues(userId);

    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: {
          name: 'DocuTrack Vault',
        },
        user: {
          id: userId,
          name: 'vault-owner',
          displayName: 'DocuTrack Vault Owner',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 }, // ES256
          { type: 'public-key', alg: -257 }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;

    if (!credential) {
      return { ok: false, error: 'Biometric setup was cancelled.' };
    }

    return {
      ok: true,
      credentialId: bufferToBase64Url(credential.rawId),
    };
  } catch (err) {
    const message =
      err instanceof DOMException && err.name === 'NotAllowedError'
        ? 'Biometric setup was cancelled or blocked by your browser.'
        : 'Could not enable biometrics on this device. Your 4-digit PIN will still work.';
    return { ok: false, error: message };
  }
}

export async function authenticateWithBiometrics(credentialId: string): Promise<{
  ok: boolean;
  error?: string;
}> {
  if (!isWebAuthnSupported() || !credentialId) {
    return { ok: false, error: 'Biometrics unavailable. Please enter your 4-digit PIN.' };
  }

  try {
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);

    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [
          {
            type: 'public-key',
            id: base64UrlToUint8Array(credentialId),
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    });

    if (!assertion) {
      return { ok: false, error: 'Verification cancelled. Enter your 4-digit PIN.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Biometric check was cancelled. Enter your 4-digit PIN.' };
  }
}
