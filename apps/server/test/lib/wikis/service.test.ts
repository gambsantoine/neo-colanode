import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SelectWikiPublication } from '@colanode/server/data/schema';
import {
  fetchWikiPublicationBySlug,
  buildWikiNodeContent,
  findWikiHome,
  isPublicFile,
  loadPublishedWiki,
  PublishedWiki,
  resolveWikiPath,
  syncWikiRoutes,
  toFileRef,
  wikiPath,
} from '@colanode/server/lib/wikis/service';

import {
  buildDocuments,
  buildPublication,
  buildUsers,
  buildWikiNodes,
  dbHooks,
  installDocument,
  block,
  node,
  queries,
  redisStore,
  resetDatabase,
  tables,
  text,
  ADMIN_ID,
  WIKI_ID,
  WORKSPACE_ID,
} from '../../api/wikis/helpers';

vi.mock('@colanode/server/data/database', async () => {
  const helpers = await import('../../api/wikis/helpers');
  return { database: helpers.fakeDatabase };
});

vi.mock('@colanode/server/data/redis', async () => {
  const helpers = await import('../../api/wikis/helpers');
  return { redis: helpers.fakeRedis };
});

const publication = (extra: Record<string, unknown> = {}) =>
  buildPublication(extra) as SelectWikiPublication;

const load = async (
  extra: Record<string, unknown> = {}
): Promise<PublishedWiki> => {
  const wiki = await loadPublishedWiki(publication(extra));
  if (!wiki) {
    throw new Error('wiki not loaded');
  }
  return wiki;
};

beforeEach(() => {
  resetDatabase({
    nodes: [
      ...buildWikiNodes(),
      // Not public: never loaded.
      node('chan', 'channel', WIKI_ID, { name: 'General' }),
      // Other workspace.
      node(
        'foreign',
        'page',
        WIKI_ID,
        { name: 'Foreign' },
        {
          workspace_id: 'other-ws',
        }
      ),
    ],
    documents: buildDocuments(),
    users: buildUsers(),
    wiki_publications: [publication()],
  });
  redisStore.clear();
});

describe('fetchWikiPublicationBySlug', () => {
  it('returns the publication of a slug', async () => {
    expect(await fetchWikiPublicationBySlug('docs')).toMatchObject({
      wiki_id: WIKI_ID,
    });
    expect(await fetchWikiPublicationBySlug('nope')).toBeUndefined();
  });
});

describe('loadPublishedWiki', () => {
  it('loads the public nodes and computes the tree', async () => {
    const wiki = await load();

    expect(wiki.wiki.id).toBe(WIKI_ID);
    expect(wiki.nodes.has('chan')).toBe(false);
    expect(wiki.nodes.has('foreign')).toBe(false);
    expect(Object.fromEntries(wiki.tree.paths)).toEqual({
      [WIKI_ID]: '',
      cat: 'guides',
      'page-install': 'guides/installation',
      'page-sub': 'guides/installation/details',
      'folder-empty': 'empty',
      'page-blank': 'page',
    });
    expect(wiki.tree.children.get('cat')!.map((child) => child.id)).toEqual([
      'page-install',
    ]);
  });

  it('returns null when the wiki node is missing or not a wiki', async () => {
    tables.nodes = tables.nodes!.filter((row) => row.id !== WIKI_ID);
    expect(await loadPublishedWiki(publication())).toBeNull();

    resetDatabase({
      nodes: [node(WIKI_ID, 'page', null, { name: 'Not a wiki' })],
    });
    expect(await loadPublishedWiki(publication())).toBeNull();
  });

  it('handles nodes without name, slug or index', async () => {
    resetDatabase({
      nodes: [
        node(WIKI_ID, 'wiki', null, {}),
        node('p', 'page', WIKI_ID, { slug: 'custom' }),
      ],
    });
    const wiki = await load();
    expect(wiki.tree.paths.get('p')).toBe('custom');
  });
});

describe('syncWikiRoutes', () => {
  it('stores the current routes and caches the fingerprint', async () => {
    const wiki = await load();
    tables.wiki_routes = [
      {
        wiki_id: WIKI_ID,
        path: 'old/path',
        node_id: 'page-install',
        is_current: true,
      },
      {
        wiki_id: WIKI_ID,
        path: 'guides',
        node_id: 'stale',
        is_current: false,
      },
    ];

    await syncWikiRoutes(wiki);

    const routes = tables.wiki_routes;
    expect(routes.find((row) => row.path === 'old/path')).toMatchObject({
      is_current: false,
    });
    expect(routes.find((row) => row.path === 'guides')).toMatchObject({
      node_id: 'cat',
      is_current: true,
    });
    expect(routes.filter((row) => row.is_current)).toHaveLength(
      wiki.tree.paths.size
    );
    expect(redisStore.get(`wiki:routes:${WIKI_ID}`)).toMatch(/^[0-9a-f]{64}$/);

    // Same tree: nothing is written again.
    queries.length = 0;
    await syncWikiRoutes(wiki);
    expect(queries).toHaveLength(0);
  });

  it('still syncs when redis fails', async () => {
    const wiki = await load();
    const { fakeRedis } = await import('../../api/wikis/helpers');
    const get = vi.spyOn(fakeRedis, 'get').mockRejectedValueOnce(new Error());
    const set = vi.spyOn(fakeRedis, 'set').mockRejectedValueOnce(new Error());

    await syncWikiRoutes(wiki);

    expect(tables.wiki_routes!.length).toBe(wiki.tree.paths.size);
    get.mockRestore();
    set.mockRestore();
  });

  it('only resets the routes of an empty tree', async () => {
    const wiki = await load();
    wiki.tree.paths.clear();
    tables.wiki_routes = [
      { wiki_id: WIKI_ID, path: 'x', node_id: 'cat', is_current: true },
    ];

    await syncWikiRoutes(wiki);

    expect(tables.wiki_routes).toEqual([
      { wiki_id: WIKI_ID, path: 'x', node_id: 'cat', is_current: false },
    ]);
    expect(queries.some((query) => query.kind === 'insert')).toBe(false);
  });
});

describe('resolveWikiPath', () => {
  it('finds current paths, redirects old ones and rejects unknown ones', async () => {
    const wiki = await load();
    tables.wiki_routes = [
      { wiki_id: WIKI_ID, path: 'old', node_id: 'page-install' },
      { wiki_id: WIKI_ID, path: 'old-home', node_id: WIKI_ID },
      { wiki_id: WIKI_ID, path: 'deleted', node_id: 'gone' },
    ];

    expect(await resolveWikiPath(wiki, 'guides/installation')).toEqual({
      type: 'found',
      nodeId: 'page-install',
    });
    expect(await resolveWikiPath(wiki, '')).toEqual({
      type: 'found',
      nodeId: WIKI_ID,
    });
    expect(await resolveWikiPath(wiki, 'old')).toEqual({
      type: 'redirect',
      path: 'guides/installation',
    });
    expect(await resolveWikiPath(wiki, 'old-home')).toEqual({
      type: 'redirect',
      path: '',
    });
    expect(await resolveWikiPath(wiki, 'deleted')).toEqual({
      type: 'not_found',
    });
    expect(await resolveWikiPath(wiki, 'never')).toEqual({
      type: 'not_found',
    });
  });
});

describe('links and files', () => {
  it('builds the path of a node, null when it has no address', async () => {
    const wiki = await load();
    expect(wikiPath(wiki, WIKI_ID)).toBe('');
    expect(wikiPath(wiki, 'cat')).toBe('guides');
    expect(wikiPath(wiki, 'file-img')).toBeNull();
  });

  it('describes a file for the reader', async () => {
    const wiki = await load();
    expect(toFileRef(wiki.nodes.get('file-pdf')!)).toEqual({
      id: 'file-pdf',
      name: 'guide é.pdf',
      mimeType: 'application/pdf',
      size: 10,
      image: false,
    });
    expect(toFileRef(wiki.nodes.get('file-img')!).image).toBe(true);
    // SVG can carry scripts: it is never an image of the page.
    expect(
      toFileRef(node('svg', 'file', 'cat', { mimeType: 'image/svg+xml' })).image
    ).toBe(false);
    expect(toFileRef(node('nameless', 'file', 'cat', {}))).toEqual({
      id: 'nameless',
      name: 'Sans titre',
      mimeType: '',
      size: 0,
      image: false,
    });
  });

  it('only exposes ready files of the wiki', async () => {
    const wiki = await load();
    expect(isPublicFile(wiki, 'file-img')?.id).toBe('file-img');
    expect(isPublicFile(wiki, 'file-pending')).toBeNull();
    expect(isPublicFile(wiki, 'cat')).toBeNull();
    expect(isPublicFile(wiki, 'missing')).toBeNull();
  });
});

describe('findWikiHome', () => {
  it('uses the chosen page, or the first page under the wiki', async () => {
    expect(findWikiHome(await load({ home_node_id: 'page-install' }))).toBe(
      'page-install'
    );
    // A chosen node that is not a page is ignored.
    expect(findWikiHome(await load({ home_node_id: 'cat' }))).toBe(
      'page-blank'
    );
    expect(findWikiHome(await load())).toBe('page-blank');
  });

  it('returns null without any top-level page', async () => {
    resetDatabase({ nodes: [node(WIKI_ID, 'wiki', null, { name: 'W' })] });
    expect(findWikiHome(await load())).toBeNull();
  });
});

describe('buildWikiNodeContent', () => {
  const build = async (nodeId: string, extra: Record<string, unknown> = {}) =>
    buildWikiNodeContent(await load(extra), nodeId);

  it('builds the wiki root from its home page', async () => {
    const content = await build(WIKI_ID, { home_node_id: 'page-install' });

    expect(content.title).toBe('Docs');
    expect(content.type).toBe('page');
    expect(content.description).toBe('Documentation');
    expect(content.blocks[0]).toMatchObject({ type: 'heading' });
    expect(content.headings).toEqual([
      { id: 'getting-started', level: 2, text: 'Getting started' },
    ]);
  });

  it('builds the list of sections of a wiki without home page', async () => {
    resetDatabase({
      nodes: [
        node(WIKI_ID, 'wiki', null, {}, { updated_at: new Date(5) }),
        node('cat', 'category', WIKI_ID, { name: '' }),
        node('f', 'file', WIKI_ID, {
          name: 'a.txt',
          status: 1,
          mimeType: 'text/plain',
          size: 3,
        }),
      ],
    });
    const content = await build(WIKI_ID);

    expect(content.title).toBe('Sans titre');
    expect(content.type).toBe('wiki');
    expect(content.description).toBeNull();
    expect(content.updatedAt).toEqual(new Date(5));
    expect(content.blocks).toEqual([]);
    expect(content.children).toEqual([
      { path: 'category', name: 'Sans titre', type: 'category' },
    ]);
    expect(content.files).toEqual([
      { id: 'f', name: 'a.txt', mimeType: 'text/plain', size: 3, image: false },
    ]);
  });

  it('shows usernames before real names on public pages', async () => {
    tables.users = tables.users!.map((user) => ({
      ...user,
      account_id: `acc-${user.id}`,
    }));
    tables.accounts = [{ id: `acc-${ADMIN_ID}`, username: 'ada_l' }];

    const json = JSON.stringify(await build('page-install'));
    expect(json).toContain('"name":"ada_l"');
    expect(json).not.toContain('Ada <Admin>');
  });

  it('builds a page with mentions, files, links and subpages', async () => {
    const content = await build('page-install');

    expect(content.title).toBe('Installation');
    expect(content.type).toBe('page');
    expect(content.updatedAt).toEqual(new Date('2026-02-01T00:00:00Z'));
    expect(content.description).toBeNull();

    expect(content.blocks.map((item) => item.type)).toEqual([
      'heading',
      'paragraph',
      'file',
      'file',
      'nodeLink',
    ]);

    // Mention resolved with the custom name, unknown ones are anonymous.
    const mentions = content.blocks[1]!.content!.filter(
      (leaf) => leaf.type === 'mention'
    );
    expect(mentions).toEqual([
      { type: 'mention', name: 'Ada <Admin>' },
      { type: 'mention', name: 'utilisateur' },
    ]);

    // Pending files and unknown pages are dropped.
    expect(content.blocks[2]!.file!.name).toBe('diagram.png');
    expect(content.blocks[3]!.file!.name).toBe('guide é.pdf');
    expect(JSON.stringify(content)).not.toContain('pending.png');
    expect(content.blocks[4]!.link).toEqual({
      path: 'guides/installation/details',
      name: 'Details',
      nodeType: 'page',
    });

    // Subpages are listed.
    expect(content.children).toEqual([
      { path: 'guides/installation/details', name: 'Details', type: 'page' },
    ]);
  });

  it('never publishes databases, their records or inline database blocks', async () => {
    const wiki = await load();
    for (const id of ['db', 'rec-1', 'rec-2']) {
      expect(wiki.nodes.has(id)).toBe(false);
      expect(wikiPath(wiki, id)).toBeNull();
    }

    // The page of the fixtures has an inline database block: it is dropped.
    const content = await buildWikiNodeContent(wiki, 'page-install');
    expect(content.blocks.map((item) => item.type)).not.toContain('database');
    expect(JSON.stringify(content)).not.toContain('First task');
  });

  it('lists the children and files of categories and folders', async () => {
    const wiki = await load();

    const category = await buildWikiNodeContent(wiki, 'cat');
    expect(category.children).toEqual([
      { path: 'guides/installation', name: 'Installation', type: 'page' },
    ]);
    // Pending files stay hidden.
    expect(category.files.map((file) => file.name)).toEqual([
      'diagram.png',
      'guide é.pdf',
    ]);

    const folder = await buildWikiNodeContent(wiki, 'folder-empty');
    expect(folder.children).toEqual([]);
    expect(folder.files).toEqual([]);
  });

  it('builds a page without rich text document as empty', async () => {
    const content = await build('page-blank');

    expect(content.title).toBe('Sans titre');
    expect(content.blocks).toEqual([]);
    expect(content.updatedAt).toEqual(new Date('2026-01-02T10:00:00Z'));
  });

  it('ignores database blocks that do not point to a database', async () => {
    tables.documents = tables.documents!.filter((row) => row.id !== 'page-sub');
    tables.documents.push(
      installDocument('page-sub', {
        x: block('x', 'database', 'page-sub', 'a0'),
        p: block('p', 'paragraph', 'page-sub', 'a1', {
          content: [text('After')],
        }),
      })
    );
    const content = await build('page-sub');
    expect(content.blocks).toMatchObject([
      { type: 'paragraph', content: [{ text: 'After' }] },
    ]);
  });

  it('does not query users when nobody is mentioned', async () => {
    resetDatabase({
      nodes: [
        node(WIKI_ID, 'wiki', null, { name: 'W' }),
        node('p', 'page', WIKI_ID, { name: 'P' }),
      ],
      documents: [
        installDocument('p', {
          a: block('a', 'paragraph', 'p', 'a0', { content: [text('Hi')] }),
        }),
      ],
    });
    await build('p');
    expect(queries.some((query) => query.table === 'users')).toBe(false);
  });
});

describe('wiki users', () => {
  it('keeps the workspace of the wiki for user lookups', async () => {
    const wiki = await load();
    await buildWikiNodeContent(wiki, 'page-install');
    const usersQuery = queries.find((query) => query.table === 'users')!;
    expect(usersQuery.wheres[0]).toEqual({
      column: 'workspace_id',
      op: '=',
      value: WORKSPACE_ID,
    });
    dbHooks.beforeExecute = null;
  });
});
