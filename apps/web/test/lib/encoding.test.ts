import { describe, expect, it } from 'vitest';

import {
  decodeJwt,
  decodeText,
  encodeText,
  hashText,
} from '@colanode/ui/lib/encoding';
import { convertedFileName, fitWidth } from '@colanode/ui/lib/image-convert';

describe('encoding', () => {
  it('round-trips every mode with unicode text', () => {
    for (const mode of ['base64', 'base64url', 'url', 'hex'] as const) {
      const text = 'héllo wörld ✓ ?&=';
      expect(decodeText(mode, encodeText(mode, text))).toBe(text);
    }
  });

  it('encodes known values', () => {
    expect(encodeText('base64', 'hello')).toBe('aGVsbG8=');
    expect(encodeText('base64url', '??>>')).toBe('Pz8-Pg');
    expect(encodeText('hex', 'hi')).toBe('6869');
  });

  it('rejects invalid input', () => {
    expect(() => decodeText('hex', 'zz')).toThrow();
    expect(() => decodeText('base64', '%%%')).toThrow();
  });

  it('hashes with SHA-256', async () => {
    expect(await hashText('SHA-256', 'abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
  });

  it('decodes a JWT and flags expiration', () => {
    const part = (value: object) =>
      encodeText('base64url', JSON.stringify(value));
    const token = `${part({ alg: 'HS256' })}.${part({ sub: '1', exp: 100 })}.sig`;
    const decoded = decodeJwt(token, 200_000);
    expect(decoded.header).toEqual({ alg: 'HS256' });
    expect(decoded.expired).toBe(true);
    expect(decoded.signed).toBe(true);
    expect(() => decodeJwt('a.b')).toThrow();
  });
});

describe('image convert', () => {
  it('fits the width without enlarging', () => {
    expect(fitWidth(2000, 1000, 1000)).toEqual({ width: 1000, height: 500 });
    expect(fitWidth(800, 600, 1000)).toEqual({ width: 800, height: 600 });
    expect(fitWidth(800, 600, 0)).toEqual({ width: 800, height: 600 });
  });

  it('renames with the new extension', () => {
    expect(convertedFileName('photo.final.png', 'image/webp')).toBe(
      'photo.final.webp'
    );
  });
});
