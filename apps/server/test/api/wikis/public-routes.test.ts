import { Readable } from 'stream';

import { fastify, FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { wikiPublicRoutes } from '@colanode/server/api/public/wiki-routes';
import { storage } from '@colanode/server/lib/storage';
import { generateWikiLinkToken } from '@colanode/server/lib/wikis/publications';
import { clearReadableWikis } from '@colanode/server/lib/wikis/readable';
import { fetchWikiVersion } from '@colanode/server/lib/wikis/version';

import {
  buildDocuments,
  buildPublication,
  buildUsers,
  buildWikiNodes,
  dbHooks,
  redisStore,
  resetDatabase,
  tables,
  WIKI_ID,
} from './helpers';

vi.mock('@colanode/server/data/database', async () => {
  const helpers = await import('./helpers');
  return { database: helpers.fakeDatabase };
});

vi.mock('@colanode/server/data/redis', async () => {
  const helpers = await import('./helpers');
  return { redis: helpers.fakeRedis };
});

// A new version on every request: each test sees the fake database as it
// is, without the cache of the previous one.
vi.mock('@colanode/server/lib/wikis/version', () => ({
  fetchWikiVersion: vi.fn(async () => `v-${Math.random()}`),
}));

vi.mock('@colanode/server/lib/storage', () => ({
  storage: { download: vi.fn() },
}));

const IP = '1.2.3.4';
const download = vi.mocked(storage.download);

let app: FastifyInstance;

const buildApp = async () => {
  const instance = fastify({ trustProxy: true });
  instance.decorateRequest('client');
  instance.addHook('onRequest', async (request) => {
    request.client = {
      ip: IP,
      platform: 'test',
      version: 'test',
      type: 'web',
    };
  });
  instance.register(wikiPublicRoutes);
  await instance.ready();
  return instance;
};

const setup = (publication: Record<string, unknown> = {}) => {
  resetDatabase({
    nodes: buildWikiNodes(),
    documents: buildDocuments(),
    users: buildUsers(),
    wiki_publications: [buildPublication(publication)],
    uploads: [
      {
        file_id: 'file-img',
        root_id: WIKI_ID,
        path: 'files/img',
        uploaded_at: new Date(),
      },
      {
        file_id: 'file-pdf',
        root_id: WIKI_ID,
        path: 'files/pdf',
        uploaded_at: new Date(),
      },
    ],
  });
};

// Publishes the wiki in link mode and returns a valid access token.
const setupLinkMode = () => {
  const { token, salt, hash } = generateWikiLinkToken(WIKI_ID);
  setup({ access: 'link', link_token_hash: hash, link_token_salt: salt });
  return token;
};

beforeEach(async () => {
  clearReadableWikis();
  redisStore.clear();
  download.mockReset();
  setup();
  app = await buildApp();
});

afterEach(async () => {
  await app.close();
});

describe('rate limit', () => {
  it('answers 429 once the reader made too many requests', async () => {
    redisStore.set(`rt:pw:${IP}`, '600');
    const response = await app.inject({
      method: 'GET',
      url: '/public/wikis/docs',
    });

    expect(response.statusCode).toBe(429);
    expect(response.json().code).toBe('too_many_requests');
  });
});

describe('POST /public/wikis/access/resolve', () => {
  const resolve = (token: unknown) =>
    app.inject({
      method: 'POST',
      url: '/public/wikis/access/resolve',
      payload: { token },
    });

  it('finds the wiki opened by an access link', async () => {
    const token = setupLinkMode();
    const response = await resolve(token);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ slug: 'docs' });
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('answers 404 for malformed, unknown or revoked tokens', async () => {
    expect((await resolve('abc')).statusCode).toBe(404);
    expect((await resolve(42)).statusCode).toBe(404);

    // Valid format but for another wiki.
    const other = generateWikiLinkToken('x'.repeat(28)).token;
    expect((await resolve(other)).statusCode).toBe(404);

    // Right wiki, wrong secret.
    setupLinkMode();
    const wrong = generateWikiLinkToken(WIKI_ID).token;
    expect((await resolve(wrong)).statusCode).toBe(404);
  });
});

describe('GET /public/wikis/:slug', () => {
  it('returns the wiki information and its navigation', async () => {
    setup({ home_node_id: 'page-install' });
    const response = await app.inject({
      method: 'GET',
      url: '/public/wikis/docs',
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('public, no-cache');
    expect(response.headers['x-content-type-options']).toBe('nosniff');

    const site = response.json();
    expect(site).toMatchObject({
      slug: 'docs',
      title: 'Docs',
      description: 'Documentation',
      access: 'public',
    });
    expect(site.homePath).toBe('guides/installation');

    const guides = site.nav.find(
      (item: { path: string }) => item.path === 'guides'
    );
    expect(guides.type).toBe('category');
    // Databases are not allowed in wikis: existing ones are not published.
    expect(
      guides.children.map((child: { path: string }) => child.path)
    ).toEqual(['guides/installation']);
    expect(site.colors).toEqual({ accent: null, background: null, text: null });
  });

  it('returns the colors chosen for the wiki', async () => {
    setup({
      accent_color: '#ff5500',
      background_color: '#101820',
      text_color: null,
    });
    const site = (
      await app.inject({ method: 'GET', url: '/public/wikis/docs' })
    ).json();
    expect(site.colors).toEqual({
      accent: '#ff5500',
      background: '#101820',
      text: null,
    });
  });

  it('answers 404 for unknown and invalid slugs', async () => {
    for (const slug of ['unknown', 'ab', 'admin']) {
      const response = await app.inject({
        method: 'GET',
        url: `/public/wikis/${slug}`,
      });
      expect(response.statusCode).toBe(404);
      expect(response.json().code).toBe('wiki_not_found');
    }
  });

  it('answers 404 when the wiki node is gone', async () => {
    tables.nodes = tables.nodes!.filter((row) => row.id !== WIKI_ID);
    const response = await app.inject({
      method: 'GET',
      url: '/public/wikis/docs',
    });
    expect(response.statusCode).toBe(404);
  });

  it('requires the access token for link wikis', async () => {
    const token = setupLinkMode();
    const url = '/public/wikis/docs';

    expect((await app.inject({ method: 'GET', url })).statusCode).toBe(404);
    expect(
      (
        await app.inject({
          method: 'GET',
          url,
          headers: { 'x-wiki-token': 'cwl_invalid' },
        })
      ).statusCode
    ).toBe(404);

    const reader = await app.inject({
      method: 'GET',
      url,
      headers: { 'x-wiki-token': token },
    });
    expect(reader.statusCode).toBe(200);
    expect(reader.headers['cache-control']).toBe('private, no-cache');
    expect(reader.json().access).toBe('link');
  });

  it('does not use cookies', async () => {
    const token = setupLinkMode();
    const response = await app.inject({
      method: 'GET',
      url: '/public/wikis/docs',
      headers: { cookie: `colanode_wiki_${WIKI_ID}=${token}` },
    });
    expect(response.statusCode).toBe(404);
  });
});

describe('GET /public/wikis/:slug/page', () => {
  const getPage = (path: string, headers: Record<string, string> = {}) =>
    app.inject({
      method: 'GET',
      url: `/public/wikis/docs/page?path=${encodeURIComponent(path)}`,
      headers,
    });

  it('returns the content of a page as data', async () => {
    const response = await getPage('Guides/Installation/');

    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toContain('application/json');
    const page = response.json();

    expect(page).toMatchObject({
      path: 'guides/installation',
      nodeId: 'page-install',
      type: 'page',
      title: 'Installation',
      updatedAt: '2026-02-01T00:00:00.000Z',
    });
    expect(page.headings).toEqual([
      { id: 'getting-started', level: 2, text: 'Getting started' },
    ]);

    const types = page.blocks.map((block: { type: string }) => block.type);
    expect(types).toEqual(['heading', 'paragraph', 'file', 'file', 'nodeLink']);
    expect(page.blocks[1].content.at(-2)).toEqual({
      type: 'mention',
      name: 'Ada <Admin>',
    });
    expect(page.blocks[2].file).toEqual({
      id: 'file-img',
      name: 'diagram.png',
      mimeType: 'image/png',
      size: 2048,
      image: true,
    });
    expect(page.blocks[3].file.image).toBe(false);
    expect(page.blocks[4].link).toEqual({
      path: 'guides/installation/details',
      name: 'Details',
      nodeType: 'page',
    });
    // The text is data: it is never turned into markup.
    expect(response.body).not.toContain('<p>');
  });

  it('does not publish databases nor their records', async () => {
    expect((await getPage('guides/tasks')).statusCode).toBe(404);
    expect((await getPage('guides/tasks/first-task')).statusCode).toBe(404);

    const site = JSON.stringify(
      (await app.inject({ method: 'GET', url: '/public/wikis/docs' })).json()
    );
    expect(site).not.toContain('Tasks');
  });

  it('lists the sections of a category with their files', async () => {
    const page = (await getPage('guides')).json();

    expect(page.type).toBe('category');
    expect(page.children.map((child: { path: string }) => child.path)).toEqual([
      'guides/installation',
    ]);
    expect(page.files.map((file: { id: string }) => file.id)).toEqual([
      'file-img',
      'file-pdf',
    ]);
  });

  it('shows the home page for the root, with the previous and next pages', async () => {
    setup({ home_node_id: 'page-install' });
    const home = (await getPage('')).json();
    expect(home.title).toBe('Docs');
    expect(home.description).toBe('Documentation');
    expect(home.previous).toBeNull();
    expect(home.next).toEqual({
      path: 'guides/installation/details',
      name: 'Details',
      type: 'page',
    });

    const page = (await getPage('guides/installation/details')).json();
    expect(page.previous.path).toBe('guides/installation');
    // Databases are skipped: the next page is the empty folder's sibling.
    expect(page.next.path).toBe('empty');
  });

  it('records the routes for later redirects', async () => {
    await getPage('');
    expect(tables.wiki_routes!.length).toBeGreaterThan(0);
  });

  it('returns the current path of a page that moved', async () => {
    tables.wiki_routes = [
      { wiki_id: WIKI_ID, path: 'old/install', node_id: 'page-install' },
      { wiki_id: WIKI_ID, path: 'old-home', node_id: WIKI_ID },
    ];

    const moved = (await getPage('old/install')).json();
    expect(moved.path).toBe('guides/installation');
    expect(moved.nodeId).toBe('page-install');

    const home = (await getPage('old-home')).json();
    expect(home.path).toBe('');
    expect(home.nodeId).toBe(WIKI_ID);
  });

  it('answers 404 for unknown pages', async () => {
    expect((await getPage('does/not/exist')).statusCode).toBe(404);
  });

  it('still answers when the routes cannot be saved', async () => {
    dbHooks.beforeExecute = (query) => {
      if (query.table === 'wiki_routes') {
        throw new Error('database down');
      }
    };
    expect((await getPage('guides')).statusCode).toBe(200);
  });

  it('lets the browser keep an unchanged page', async () => {
    // A stable version, so that both requests describe the same state.
    vi.mocked(fetchWikiVersion).mockResolvedValue('v-fixed');
    const response = await getPage('guides');
    const etag = response.headers.etag as string;
    expect(etag).toMatch(/^W\//);

    const cached = await getPage('guides', { 'if-none-match': etag });
    expect(cached.statusCode).toBe(304);
    expect(cached.body).toBe('');
  });

  it('requires the access token for link wikis', async () => {
    const token = setupLinkMode();

    expect((await getPage('guides')).statusCode).toBe(404);
    const reader = await getPage('guides', { 'x-wiki-token': token });
    expect(reader.statusCode).toBe(200);
    expect(reader.headers['cache-control']).toBe('private, no-cache');
  });
});

describe('GET /public/wikis/:slug/files/:fileId/:name', () => {
  const url = (id: string, name: string) =>
    `/public/wikis/docs/files/${id}/${name}`;

  it('shows common images inline', async () => {
    download.mockResolvedValue({
      stream: Readable.from([Buffer.from('PNG')]),
    } as never);

    const response = await app.inject({
      method: 'GET',
      url: url('file-img', 'diagram.png'),
    });

    expect(response.statusCode).toBe(200);
    expect(download).toHaveBeenCalledWith('files/img');
    expect(response.body).toBe('PNG');
    expect(response.headers['content-type']).toBe('image/png');
    expect(response.headers['content-disposition']).toBe(
      "inline; filename*=UTF-8''diagram.png"
    );
    expect(response.headers['content-security-policy']).toBe(
      "default-src 'none'; sandbox"
    );
    expect(response.headers['cache-control']).toBe('public, max-age=300');
  });

  it('downloads other files as attachments', async () => {
    download.mockResolvedValue({ stream: Readable.from(['PDF']) } as never);

    const response = await app.inject({
      method: 'GET',
      url: url('file-pdf', 'guide.pdf'),
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toBe('application/octet-stream');
    expect(response.headers['content-disposition']).toBe(
      "attachment; filename*=UTF-8''guide%20%C3%A9.pdf"
    );
  });

  it('falls back to a generic name and type for files without metadata', async () => {
    tables.nodes!.push({
      ...tables.nodes!.find((row) => row.id === 'file-img')!,
      id: 'file-bare',
      attributes: { type: 'file', status: 1 },
    });
    tables.uploads!.push({
      file_id: 'file-bare',
      root_id: WIKI_ID,
      path: 'files/bare',
      uploaded_at: new Date(),
    });
    download.mockResolvedValue({ stream: Readable.from(['x']) } as never);

    const response = await app.inject({
      method: 'GET',
      url: url('file-bare', 'x'),
    });

    expect(response.headers['content-type']).toBe('application/octet-stream');
    expect(response.headers['content-disposition']).toBe(
      "attachment; filename*=UTF-8''Sans%20titre"
    );
  });

  it('keeps files of link wikis private', async () => {
    const token = setupLinkMode();
    download.mockResolvedValue({ stream: Readable.from(['PNG']) } as never);

    const anonymous = await app.inject({
      method: 'GET',
      url: url('file-img', 'diagram.png'),
    });
    expect(anonymous.statusCode).toBe(404);

    const response = await app.inject({
      method: 'GET',
      url: url('file-img', 'diagram.png'),
      headers: { 'x-wiki-token': token },
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('private, max-age=300');
  });

  it('answers 404 for unknown, pending or not uploaded files', async () => {
    const urls = [
      url('missing', 'x'),
      url('file-pending', 'pending.png'),
      url('cat', 'x'),
      '/public/wikis/nope/files/file-img/diagram.png',
    ];
    for (const target of urls) {
      expect(
        (await app.inject({ method: 'GET', url: target })).statusCode
      ).toBe(404);
    }

    tables.uploads = [
      {
        file_id: 'file-img',
        root_id: WIKI_ID,
        path: 'files/img',
        uploaded_at: null,
      },
    ];
    expect(
      (
        await app.inject({
          method: 'GET',
          url: url('file-img', 'diagram.png'),
        })
      ).statusCode
    ).toBe(404);
    expect(
      (
        await app.inject({
          method: 'GET',
          url: url('file-pdf', 'guide.pdf'),
        })
      ).statusCode
    ).toBe(404);
    expect(download).not.toHaveBeenCalled();
  });

  it('answers 404 when the storage fails', async () => {
    download.mockRejectedValue(new Error('gone'));
    const response = await app.inject({
      method: 'GET',
      url: url('file-img', 'diagram.png'),
    });
    expect(response.statusCode).toBe(404);
  });
});

describe('search', () => {
  it('is not served anymore', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/public/wikis/docs/search?q=installation',
    });
    expect(response.statusCode).toBe(404);
  });
});

describe('legacy server-rendered addresses', () => {
  it('are not served anymore', async () => {
    for (const url of ['/wiki/docs', '/wiki/docs/guides', '/s/abc']) {
      expect((await app.inject({ method: 'GET', url })).statusCode).toBe(404);
    }
  });
});
