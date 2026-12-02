import { fastify, FastifyInstance } from 'fastify';
import {
  serializerCompiler,
  validatorCompiler,
} from 'fastify-type-provider-zod';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiErrorCode } from '@colanode/core';
import { errorHandler } from '@colanode/server/api/client/plugins/error-handler';
import { wikiRoutes } from '@colanode/server/api/client/routes/workspaces/wikis';
import { SelectNode } from '@colanode/server/data/schema';
import { fetchNodeTree } from '@colanode/server/lib/nodes';
import { verifyWikiLinkToken } from '@colanode/server/lib/wikis/publications';

import {
  ADMIN_ID,
  buildPublication,
  dbHooks,
  EDITOR_ID,
  node,
  redisStore,
  resetDatabase,
  tables,
  WIKI_ID,
  WORKSPACE_ID,
} from './helpers';

vi.mock('@colanode/server/data/database', async () => {
  const helpers = await import('./helpers');
  return { database: helpers.fakeDatabase };
});

vi.mock('@colanode/server/data/redis', async () => {
  const helpers = await import('./helpers');
  return { redis: helpers.fakeRedis };
});

vi.mock('@colanode/server/data/redis', async () => {
  const helpers = await import('./helpers');
  return { redis: helpers.fakeRedis };
});

vi.mock('@colanode/server/lib/nodes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@colanode/server/lib/nodes')>()),
  fetchNodeTree: vi.fn(),
}));

const fetchTree = vi.mocked(fetchNodeTree);

const OTHER_WIKI_ID = 'other'.padEnd(28, '0');

let app: FastifyInstance;
let currentUserId = ADMIN_ID;

const wikiNode = (extra: Partial<SelectNode> = {}) =>
  node(
    WIKI_ID,
    'wiki',
    null,
    {
      name: 'Docs',
      collaborators: { [ADMIN_ID]: 'admin', [EDITOR_ID]: 'editor' },
    },
    extra
  );

const buildApp = async () => {
  const instance = fastify();
  instance.setValidatorCompiler(validatorCompiler);
  instance.setSerializerCompiler(serializerCompiler);
  instance.register(errorHandler);
  instance.decorateRequest('workspace');
  instance.addHook('onRequest', async (request) => {
    request.workspace = {
      id: WORKSPACE_ID,
      maxFileSize: '0',
      status: 1,
      user: { id: currentUserId, accountId: 'acc', role: 'owner' },
    } as never;
  });
  instance.register(wikiRoutes, { prefix: '/wikis' });
  await instance.ready();
  return instance;
};

const putPublication = (body: Record<string, unknown>, wikiId = WIKI_ID) =>
  app.inject({
    method: 'PUT',
    url: `/wikis/${wikiId}/publication`,
    payload: body,
  });

beforeEach(async () => {
  currentUserId = ADMIN_ID;
  resetDatabase({ wiki_publications: [] });
  fetchTree.mockReset();
  fetchTree.mockImplementation(async (id) =>
    id === WIKI_ID ? [wikiNode()] : []
  );
  app = await buildApp();
});

afterEach(async () => {
  await app.close();
});

describe('GET /wikis/slug-availability', () => {
  it('normalizes and checks a free slug', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/wikis/slug-availability?slug=%20My-Docs%20',
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      slug: 'my-docs',
      valid: true,
      available: true,
    });
  });

  it('flags invalid and reserved slugs', async () => {
    for (const slug of ['ab', 'admin', 'not_valid']) {
      const response = await app.inject({
        method: 'GET',
        url: `/wikis/slug-availability?slug=${slug}`,
      });
      expect(response.json()).toMatchObject({ valid: false, available: false });
    }
  });

  it('reports slugs used by another wiki only', async () => {
    tables.wiki_publications = [
      buildPublication({ wiki_id: OTHER_WIKI_ID, slug: 'docs' }),
    ];

    const taken = await app.inject({
      method: 'GET',
      url: '/wikis/slug-availability?slug=docs',
    });
    expect(taken.json()).toMatchObject({ valid: true, available: false });

    const own = await app.inject({
      method: 'GET',
      url: `/wikis/slug-availability?slug=docs&wikiId=${OTHER_WIKI_ID}`,
    });
    expect(own.json()).toMatchObject({ valid: true, available: true });
  });
});

describe('admin checks', () => {
  const requests = () => [
    app.inject({ method: 'GET', url: `/wikis/${WIKI_ID}/publication` }),
    putPublication({ slug: 'docs', access: 'public' }),
    app.inject({ method: 'DELETE', url: `/wikis/${WIKI_ID}/publication` }),
    app.inject({ method: 'POST', url: `/wikis/${WIKI_ID}/publication/link` }),
  ];

  it('answers 404 when the node is not a wiki of the workspace', async () => {
    const cases: SelectNode[][] = [
      [],
      [node('child', 'page', null, {})],
      [node(WIKI_ID, 'space', null, {})],
      [wikiNode({ workspace_id: 'other-ws' })],
    ];

    for (const tree of cases) {
      fetchTree.mockResolvedValue(tree);
      for (const response of await Promise.all(requests())) {
        expect(response.statusCode).toBe(404);
        expect(response.json()).toEqual({
          code: ApiErrorCode.WikiNotFound,
          message: 'Wiki not found.',
        });
      }
    }
  });

  it('answers 403 to members that are not admins of the wiki', async () => {
    for (const userId of [EDITOR_ID, 'stranger']) {
      currentUserId = userId;
      for (const response of await Promise.all(requests())) {
        expect(response.statusCode).toBe(403);
        expect(response.json().code).toBe(ApiErrorCode.WikiNoAccess);
      }
    }
    expect(tables.wiki_publications).toEqual([]);
  });
});

describe('GET /wikis/:wikiId/publication', () => {
  it('returns null for an unpublished wiki', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/wikis/${WIKI_ID}/publication`,
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ publication: null });
  });

  it('returns the publication with its address', async () => {
    tables.wiki_publications = [buildPublication({ link_token_hash: 'h' })];
    const response = await app.inject({
      method: 'GET',
      url: `/wikis/${WIKI_ID}/publication`,
      headers: { host: 'colanode.test' },
    });
    expect(response.json()).toEqual({
      publication: {
        wikiId: WIKI_ID,
        slug: 'docs',
        access: 'public',
        homeNodeId: null,
        colors: { accent: null, background: null, text: null },
        url: 'http://colanode.test/wiki/docs',
        hasLink: true,
        createdAt: '2026-01-02T10:00:00.000Z',
        updatedAt: null,
      },
    });
  });
});

describe('PUT /wikis/:wikiId/publication', () => {
  it('publishes a wiki', async () => {
    tables.nodes = [
      { id: 'page-1', root_id: WIKI_ID, type: 'page', attributes: {} },
    ];
    const response = await putPublication({
      slug: ' My-Docs ',
      access: 'public',
      homeNodeId: 'page-1',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      wikiId: WIKI_ID,
      slug: 'my-docs',
      access: 'public',
      homeNodeId: 'page-1',
      url: 'http://localhost/wiki/my-docs',
    });
    expect(tables.wiki_publications).toHaveLength(1);
    expect(tables.wiki_publications![0]).toMatchObject({
      workspace_id: WORKSPACE_ID,
      created_by: ADMIN_ID,
    });
  });

  it('gives a wiki shared by link an internal address, whatever was sent', async () => {
    const first = await putPublication({ slug: 'chosen', access: 'link' });

    expect(first.statusCode).toBe(200);
    expect(first.json().slug).toMatch(/^lien-[0-9a-f]{20}$/);

    // The internal address stays the same while the wiki stays shared by link.
    const second = await putPublication({ access: 'link' });
    expect(second.json().slug).toBe(first.json().slug);
  });

  it('refuses a public wiki without an address', async () => {
    const response = await putPublication({ access: 'public' });
    expect(response.statusCode).toBe(400);
  });

  it('updates the publication and keeps routes of the same slug', async () => {
    tables.wiki_publications = [buildPublication()];
    tables.wiki_routes = [{ wiki_id: WIKI_ID, path: 'a', node_id: 'n' }];

    const response = await putPublication({ slug: 'docs', access: 'public' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      access: 'public',
      homeNodeId: null,
    });
    expect(response.json().updatedAt).not.toBeNull();
    expect(tables.wiki_publications![0]).toMatchObject({
      updated_by: ADMIN_ID,
    });
    expect(tables.wiki_routes).toHaveLength(1);
  });

  it('forgets the old routes when the slug changes', async () => {
    tables.wiki_publications = [buildPublication()];
    tables.wiki_routes = [
      { wiki_id: WIKI_ID, path: 'a', node_id: 'n' },
      { wiki_id: OTHER_WIKI_ID, path: 'b', node_id: 'm' },
    ];

    const response = await putPublication({
      slug: 'handbook',
      access: 'public',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().slug).toBe('handbook');
    expect(tables.wiki_routes).toEqual([
      { wiki_id: OTHER_WIKI_ID, path: 'b', node_id: 'm' },
    ]);
  });

  it('rejects invalid slugs', async () => {
    const response = await putPublication({ slug: 'API', access: 'public' });
    expect(response.statusCode).toBe(400);
    expect(response.json().code).toBe(ApiErrorCode.WikiSlugInvalid);
  });

  it('rejects bodies that do not match the schema', async () => {
    const response = await putPublication({ slug: 'docs', access: 'secret' });
    expect(response.statusCode).toBe(400);
    expect(response.json().code).toBe(ApiErrorCode.ValidationError);
  });

  it('rejects slugs used by another wiki', async () => {
    tables.wiki_publications = [
      buildPublication({ wiki_id: OTHER_WIKI_ID, slug: 'docs' }),
    ];
    const response = await putPublication({ slug: 'docs', access: 'public' });
    expect(response.statusCode).toBe(409);
    expect(response.json().code).toBe(ApiErrorCode.WikiSlugTaken);
  });

  it('answers 409 when the database refuses the slug', async () => {
    dbHooks.beforeExecute = (query) => {
      if (query.kind === 'insert') {
        throw Object.assign(new Error('duplicate key value'), {
          code: '23505',
          constraint: 'wiki_publications_slug_key',
        });
      }
    };
    const response = await putPublication({ slug: 'docs', access: 'public' });
    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({
      code: ApiErrorCode.WikiSlugTaken,
      message: 'This address is already used by another wiki.',
    });
  });
});

describe('PUT /wikis/:wikiId/publication (settings kept or reset)', () => {
  it('does not turn other database errors into a taken address', async () => {
    dbHooks.beforeExecute = (query) => {
      if (query.kind === 'insert') {
        throw new Error('connection lost');
      }
    };
    const response = await putPublication({ slug: 'docs', access: 'public' });
    expect(response.statusCode).toBe(500);
  });

  it('keeps the chosen home page when the request leaves it out', async () => {
    tables.wiki_publications = [buildPublication({ home_node_id: 'page-1' })];

    const response = await putPublication({ slug: 'docs', access: 'public' });

    expect(response.statusCode).toBe(200);
    expect(response.json().homeNodeId).toBe('page-1');
  });

  it('refuses a home page outside the wiki', async () => {
    tables.nodes = [
      { id: 'elsewhere', root_id: 'other-root', type: 'page', attributes: {} },
    ];
    const response = await putPublication({
      slug: 'docs',
      access: 'public',
      homeNodeId: 'elsewhere',
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().code).toBe(ApiErrorCode.WikiHomeInvalid);
  });

  it('drops the access link when the wiki becomes public', async () => {
    tables.wiki_publications = [
      buildPublication({
        access: 'link',
        link_token_hash: 'hash',
        link_token_salt: 'salt',
      }),
    ];

    const response = await putPublication({ slug: 'docs', access: 'public' });

    expect(response.statusCode).toBe(200);
    expect(response.json().hasLink).toBe(false);
    expect(tables.wiki_publications![0]).toMatchObject({
      link_token_hash: null,
      link_token_salt: null,
    });
  });

  it('forgets the stored routes fingerprint when the slug changes', async () => {
    tables.wiki_publications = [buildPublication()];
    redisStore.set(`wiki:routes:${WIKI_ID}`, 'fingerprint');

    await putPublication({ slug: 'handbook', access: 'public' });

    expect(redisStore.has(`wiki:routes:${WIKI_ID}`)).toBe(false);
  });
});

describe('DELETE /wikis/:wikiId/publication', () => {
  it('removes the publication and its routes', async () => {
    tables.wiki_publications = [
      buildPublication(),
      buildPublication({ wiki_id: OTHER_WIKI_ID, slug: 'other' }),
    ];
    tables.wiki_routes = [
      { wiki_id: WIKI_ID, path: 'a', node_id: 'n' },
      { wiki_id: OTHER_WIKI_ID, path: 'b', node_id: 'm' },
    ];

    const response = await app.inject({
      method: 'DELETE',
      url: `/wikis/${WIKI_ID}/publication`,
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ success: true });
    expect(tables.wiki_publications!.map((row) => row.wiki_id)).toEqual([
      OTHER_WIKI_ID,
    ]);
    expect(tables.wiki_routes!.map((row) => row.wiki_id)).toEqual([
      OTHER_WIKI_ID,
    ]);
  });
});

describe('POST /wikis/:wikiId/publication/link', () => {
  it('requires a publication', async () => {
    const response = await app.inject({
      method: 'POST',
      url: `/wikis/${WIKI_ID}/publication/link`,
    });
    expect(response.statusCode).toBe(404);
    expect(response.json().code).toBe(ApiErrorCode.WikiNotPublished);
  });

  it('creates a new access link and revokes the previous one', async () => {
    tables.wiki_publications = [buildPublication({ access: 'link' })];

    const first = await app.inject({
      method: 'POST',
      url: `/wikis/${WIKI_ID}/publication/link`,
      headers: { host: 'colanode.test' },
    });
    expect(first.statusCode).toBe(200);
    const firstUrl: string = first.json().linkUrl;
    expect(firstUrl).toMatch(/^http:\/\/colanode\.test\/wiki\/_\/s\/cwl_/);
    const firstToken = firstUrl.split('/wiki/_/s/')[1]!;

    const publication = tables.wiki_publications![0] as never;
    expect(verifyWikiLinkToken(publication, firstToken)).toBe(true);
    expect(tables.wiki_publications![0]).toMatchObject({
      updated_by: ADMIN_ID,
    });

    const second = await app.inject({
      method: 'POST',
      url: `/wikis/${WIKI_ID}/publication/link`,
    });
    const secondToken = (second.json().linkUrl as string).split(
      '/wiki/_/s/'
    )[1]!;
    const updated = tables.wiki_publications![0] as never;
    expect(verifyWikiLinkToken(updated, secondToken)).toBe(true);
    expect(verifyWikiLinkToken(updated, firstToken)).toBe(false);
  });
});

describe('PUT /wikis/:wikiId/publication colors', () => {
  it('saves the chosen colors, lower-cased', async () => {
    const response = await putPublication({
      slug: 'docs',
      access: 'public',
      colors: { accent: '#FF5500', background: '#101820', text: '#F2F2F2' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().colors).toEqual({
      accent: '#ff5500',
      background: '#101820',
      text: '#f2f2f2',
    });
    expect(tables.wiki_publications![0]).toMatchObject({
      accent_color: '#ff5500',
      background_color: '#101820',
      text_color: '#f2f2f2',
    });
  });

  it('keeps the colors that the request does not mention', async () => {
    await putPublication({
      slug: 'docs',
      access: 'public',
      colors: { accent: '#ff5500', background: '#101820' },
    });

    const kept = await putPublication({ slug: 'docs', access: 'link' });
    expect(kept.json().colors).toEqual({
      accent: '#ff5500',
      background: '#101820',
      text: null,
    });

    const partial = await putPublication({
      slug: 'docs',
      access: 'link',
      colors: { text: '#ffffff' },
    });
    expect(partial.json().colors).toEqual({
      accent: '#ff5500',
      background: '#101820',
      text: '#ffffff',
    });
  });

  it('brings a color back to the default theme with null', async () => {
    await putPublication({
      slug: 'docs',
      access: 'public',
      colors: { accent: '#ff5500', text: '#ffffff' },
    });

    const reset = await putPublication({
      slug: 'docs',
      access: 'public',
      colors: { accent: null },
    });
    expect(reset.json().colors).toEqual({
      accent: null,
      background: null,
      text: '#ffffff',
    });
  });

  it('refuses anything that is not a #rrggbb color', async () => {
    for (const accent of ['red', '#fff', '#gggggg', 'url(x)', '#ff5500;}']) {
      const response = await putPublication({
        slug: 'docs',
        access: 'public',
        colors: { accent },
      });
      expect(response.statusCode).toBe(400);
    }
    expect(tables.wiki_publications).toHaveLength(0);
  });
});
