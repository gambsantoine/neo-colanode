import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  fetchWikiPage,
  forgetWikiToken,
  getWikiToken,
  parseAccessInput,
  resolveAccessToken,
  saveWikiToken,
  WikiApiError,
} from '@colanode/web/wiki/api';

const TOKEN = `cwl_${'a1'.repeat(30)}`;

const respond = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

beforeEach(() => {
  localStorage.clear();
  vi.stubEnv('VITE_WIKI_API_URL', 'https://api.test/');
});

describe('parseAccessInput', () => {
  it('extracts the secret from a pasted link or from the secret alone', () => {
    expect(parseAccessInput(`https://panel.test/wiki/_/s/${TOKEN}`)).toBe(
      TOKEN
    );
    expect(parseAccessInput(`  ${TOKEN}  `)).toBe(TOKEN);
  });

  it('refuses anything else', () => {
    expect(parseAccessInput('')).toBeNull();
    expect(parseAccessInput('https://panel.test/wiki/docs')).toBeNull();
  });
});

describe('access tokens', () => {
  it('are kept per wiki', () => {
    saveWikiToken('docs', TOKEN);
    expect(getWikiToken('docs')).toBe(TOKEN);
    expect(getWikiToken('other')).toBeNull();

    forgetWikiToken('docs');
    expect(getWikiToken('docs')).toBeNull();
  });

  it('do not break the reader when the storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(getWikiToken('docs')).toBeNull();
    expect(() => saveWikiToken('docs', TOKEN)).not.toThrow();
  });
});

describe('requests', () => {
  it('call the content API of the server with the access header', async () => {
    saveWikiToken('docs', TOKEN);
    const fetchMock = vi.fn().mockResolvedValue(respond(200, { title: 'A' }));
    vi.stubGlobal('fetch', fetchMock);

    await fetchWikiPage('docs', 'guides/a b');

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(
      'https://api.test/public/wikis/docs/page?path=guides%2Fa%20b'
    );
    expect(init.headers['x-wiki-token']).toBe(TOKEN);
  });

  it('send no header for a public wiki', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respond(200));
    vi.stubGlobal('fetch', fetchMock);

    await fetchWikiPage('docs', '');
    expect(fetchMock.mock.calls[0]![1].headers).toEqual({});
  });

  it('report the status of a failed request', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respond(404)));
    await expect(fetchWikiPage('docs', '')).rejects.toMatchObject({
      constructor: WikiApiError,
      status: 404,
    });
  });

  it('resolve an access link without sending any other secret', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respond(200, { slug: 'docs' }));
    vi.stubGlobal('fetch', fetchMock);

    expect(await resolveAccessToken(TOKEN)).toEqual({ slug: 'docs' });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.test/public/wikis/access/resolve');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ token: TOKEN });
  });
});
