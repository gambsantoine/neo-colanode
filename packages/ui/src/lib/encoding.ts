// Pure helpers of the encoder / decoder tool. Everything runs in the browser.

export type EncodingMode = 'base64' | 'base64url' | 'url' | 'hex';

export const encodingModes: { id: EncodingMode; label: string }[] = [
  { id: 'base64', label: 'Base64' },
  { id: 'base64url', label: 'Base64 URL-safe' },
  { id: 'url', label: 'URL' },
  { id: 'hex', label: 'Hex' },
];

const toBase64 = (bytes: Uint8Array): string => {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
};

const fromBase64 = (value: string): Uint8Array => {
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
};

const fromBase64Url = (value: string): string => {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  return normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
};

const decoder = new TextDecoder('utf-8', { fatal: true });

export const encodeText = (mode: EncodingMode, text: string): string => {
  const bytes = new TextEncoder().encode(text);
  switch (mode) {
    case 'base64':
      return toBase64(bytes);
    case 'base64url':
      return toBase64(bytes)
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
    case 'url':
      return encodeURIComponent(text);
    case 'hex':
      return Array.from(bytes, (byte) =>
        byte.toString(16).padStart(2, '0')
      ).join('');
  }
};

// Throws an Error with a readable message when `text` is not valid.
export const decodeText = (mode: EncodingMode, text: string): string => {
  const value = text.trim();
  try {
    switch (mode) {
      case 'base64':
        return decoder.decode(fromBase64(value.replace(/\s+/g, '')));
      case 'base64url':
        return decoder.decode(
          fromBase64(fromBase64Url(value.replace(/\s+/g, '')))
        );
      case 'url':
        return decodeURIComponent(value.replace(/\+/g, ' '));
      case 'hex': {
        const clean = value.replace(/\s+/g, '').replace(/^0x/i, '');
        if (clean.length % 2 !== 0 || !/^[0-9a-f]*$/i.test(clean)) {
          throw new Error('invalid hex');
        }
        const bytes = new Uint8Array(clean.length / 2);
        for (let i = 0; i < bytes.length; i++) {
          bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
        }
        return decoder.decode(bytes);
      }
    }
  } catch {
    throw new Error(
      `Not a valid ${encodingModes.find((m) => m.id === mode)?.label} text.`
    );
  }
};

export type HashAlgorithm = 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512';

export const hashAlgorithms: HashAlgorithm[] = [
  'SHA-1',
  'SHA-256',
  'SHA-384',
  'SHA-512',
];

export const hashText = async (
  algorithm: HashAlgorithm,
  text: string
): Promise<string> => {
  const digest = await crypto.subtle.digest(
    algorithm,
    new TextEncoder().encode(text)
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('');
};

export interface DecodedJwt {
  header: unknown;
  payload: unknown;
  // Whether the signature part is present (it is never verified here).
  signed: boolean;
  // ISO date of the `exp` claim, and whether it is in the past.
  expiresAt?: string;
  expired?: boolean;
}

// Reads a JWT without verifying it: the signature needs the key.
export const decodeJwt = (token: string, now = Date.now()): DecodedJwt => {
  const parts = token
    .trim()
    .replace(/^Bearer\s+/i, '')
    .split('.');
  if (parts.length !== 3) {
    throw new Error('A JWT has three parts separated by dots.');
  }

  const parse = (part: string): unknown => {
    try {
      return JSON.parse(decoder.decode(fromBase64(fromBase64Url(part))));
    } catch {
      throw new Error('The header or the payload is not valid JSON.');
    }
  };

  const [headerPart = '', payloadPart = '', signature = ''] = parts;
  const header = parse(headerPart);
  const payload = parse(payloadPart);
  const result: DecodedJwt = { header, payload, signed: signature.length > 0 };

  const exp = (payload as { exp?: unknown } | null)?.exp;
  if (typeof exp === 'number') {
    result.expiresAt = new Date(exp * 1000).toISOString();
    result.expired = exp * 1000 < now;
  }

  return result;
};
