import { randomUUID } from 'crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { WorkspaceStatus } from '@colanode/core';
import { database } from '@colanode/server/data/database';
import { updateNode } from '@colanode/server/lib/nodes';
import { deleteWikiPublication } from '@colanode/server/lib/wikis/cleanup';

import { buildTestApp } from '../../helpers/app';
import {
  buildAuthHeader,
  createAccount,
  createCategoryNode,
  createDevice,
  createPageNode,
  createUser,
  createWikiNode,
  createWorkspace,
} from '../../helpers/seed';

// End to end on a real Postgres: migration, publication API, readable
// addresses, redirects after a rename, access links.
const app = buildTestApp();

beforeAll(async () => {
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

const setDocument = async (
  nodeId: string,
  workspaceId: string,
  userId: string,
  text: string
) => {
  await database
    .insertInto('documents')
    .values({
      id: nodeId,
      workspace_id: workspaceId,
      revision: '1',
      content: JSON.stringify({
        type: 'rich_text',
        blocks: {
          [`${nodeId}-b1`]: {
            id: `${nodeId}-b1`,
            type: 'paragraph',
            parentId: nodeId,
            index: 'a0',
            content: [{ type: 'text', text }],
          },
        },
      }),
      created_at: new Date(),
      created_by: userId,
    })
    .execute();
};

// Random, so that two calls in the same millisecond never collide.
const uniqueSuffix = () => randomUUID().replace(/-/g, '').slice(0, 10);

const setup = async (slugSuffix: string) => {
  const account = await createAccount();
  const workspace = await createWorkspace({ createdBy: account.id });
  const user = await createUser({
    workspaceId: workspace.id,
    account,
    role: 'owner',
  });
  const { token } = await createDevice({ accountId: account.id });

  const wikiId = await createWikiNode({
    workspaceId: workspace.id,
    userId: user.id,
    name: 'Product Docs',
  });
  const homeId = await createPageNode({
    workspaceId: workspace.id,
    userId: user.id,
    parentId: wikiId,
    rootId: wikiId,
    name: 'Accueil',
  });
  const categoryId = await createCategoryNode({
    workspaceId: workspace.id,
    userId: user.id,
    parentId: wikiId,
    rootId: wikiId,
    name: 'Guides',
  });
  const pageId = await createPageNode({
    workspaceId: workspace.id,
    userId: user.id,
    parentId: categoryId,
    rootId: wikiId,
    name: 'Premiers pas',
  });

  await setDocument(homeId, workspace.id, user.id, 'Bienvenue dans la doc');
  await setDocument(pageId, workspace.id, user.id, 'Installer le serveur');

  return {
    workspace,
    user,
    wikiId,
    pageId,
    slug: `docs-${slugSuffix}`,
    headers: buildAuthHeader(token),
    base: `/client/v1/workspaces/${workspace.id}/wikis/${wikiId}`,
  };
};

const site = (slug: string, headers: Record<string, string> = {}) => ({
  method: 'GET' as const,
  url: `/public/wikis/${slug}`,
  headers,
});

const page = (
  slug: string,
  path: string,
  headers: Record<string, string> = {}
) => ({
  method: 'GET' as const,
  url: `/public/wikis/${slug}/page?path=${encodeURIComponent(path)}`,
  headers,
});

// The secret of an access link, as the web app keeps it for the reader.
const tokenOf = (linkUrl: string) => linkUrl.split('/wiki/_/s/')[1]!;

describe('wiki publication (real database)', () => {
  it('publishes a wiki as content for the reader', async () => {
    const ctx = await setup(uniqueSuffix());

    expect((await app.inject(site(ctx.slug))).statusCode).toBe(404);

    const publish = await app.inject({
      method: 'PUT',
      url: `${ctx.base}/publication`,
      headers: ctx.headers,
      payload: { slug: ctx.slug, access: 'public' },
    });
    expect(publish.statusCode).toBe(200);
    expect(publish.json()).toMatchObject({ slug: ctx.slug, access: 'public' });
    expect(publish.json().url).toMatch(new RegExp(`/wiki/${ctx.slug}$`));

    const info = await app.inject(site(ctx.slug));
    expect(info.statusCode).toBe(200);
    expect(info.json()).toMatchObject({
      slug: ctx.slug,
      title: 'Product Docs',
    });
    expect(info.json().nav).toMatchObject([
      { path: 'accueil', type: 'page' },
      { path: 'guides', type: 'category' },
    ]);

    const home = await app.inject(page(ctx.slug, ''));
    expect(home.statusCode).toBe(200);
    expect(home.headers['content-type']).toContain('application/json');
    expect(JSON.stringify(home.json().blocks)).toContain(
      'Bienvenue dans la doc'
    );

    const content = await app.inject(page(ctx.slug, 'guides/premiers-pas'));
    expect(content.statusCode).toBe(200);
    expect(content.json().title).toBe('Premiers pas');
    expect(JSON.stringify(content.json().blocks)).toContain(
      'Installer le serveur'
    );
  });

  it('returns the new path of a renamed page', async () => {
    const ctx = await setup(uniqueSuffix());
    await app.inject({
      method: 'PUT',
      url: `${ctx.base}/publication`,
      headers: ctx.headers,
      payload: { slug: ctx.slug, access: 'public' },
    });
    await app.inject(page(ctx.slug, 'guides/premiers-pas'));

    const renamed = await updateNode({
      nodeId: ctx.pageId,
      userId: ctx.user.id,
      workspaceId: ctx.workspace.id,
      updater(attributes) {
        if (attributes.type !== 'page') {
          throw new Error('Not a page');
        }
        attributes.name = 'Démarrage rapide';
        return attributes;
      },
    });
    expect(renamed).toBe(true);

    const old = await app.inject(page(ctx.slug, 'guides/premiers-pas'));
    expect(old.statusCode).toBe(200);
    expect(old.json().path).toBe('guides/demarrage-rapide');
    expect(old.json().title).toBe('Démarrage rapide');
  });

  it('protects a wiki published with an access link', async () => {
    const ctx = await setup(uniqueSuffix());
    const publish = await app.inject({
      method: 'PUT',
      url: `${ctx.base}/publication`,
      headers: ctx.headers,
      payload: { access: 'link' },
    });
    // No chosen address: the server gives an internal one.
    const internal: string = publish.json().slug;
    expect(internal).toMatch(/^lien-[0-9a-f]{20}$/);

    const link = await app.inject({
      method: 'POST',
      url: `${ctx.base}/publication/link`,
      headers: ctx.headers,
    });
    expect(link.statusCode).toBe(200);
    const token = tokenOf(link.json().linkUrl);
    expect(token).toMatch(/^cwl_/);

    expect((await app.inject(site(internal))).statusCode).toBe(404);

    // The pasted link tells which wiki it opens.
    const resolved = await app.inject({
      method: 'POST',
      url: '/public/wikis/access/resolve',
      payload: { token },
    });
    expect(resolved.json()).toEqual({ slug: internal });

    const headers = { 'x-wiki-token': token };
    const reader = await app.inject(site(internal, headers));
    expect(reader.statusCode).toBe(200);
    expect(reader.headers['cache-control']).toContain('private');

    // A new link revokes the previous one.
    await app.inject({
      method: 'POST',
      url: `${ctx.base}/publication/link`,
      headers: ctx.headers,
    });
    expect((await app.inject(site(internal, headers))).statusCode).toBe(404);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/public/wikis/access/resolve',
          payload: { token },
        })
      ).statusCode
    ).toBe(404);
  });

  it('refuses a slug already used and unpublishes', async () => {
    const first = await setup(uniqueSuffix());
    const second = await setup('unused');
    await app.inject({
      method: 'PUT',
      url: `${first.base}/publication`,
      headers: first.headers,
      payload: { slug: first.slug, access: 'public' },
    });

    const taken = await app.inject({
      method: 'PUT',
      url: `${second.base}/publication`,
      headers: second.headers,
      payload: { slug: first.slug, access: 'public' },
    });
    expect(taken.statusCode).toBe(409);

    const removed = await app.inject({
      method: 'DELETE',
      url: `${first.base}/publication`,
      headers: first.headers,
    });
    expect(removed.statusCode).toBe(200);
    expect((await app.inject(site(first.slug))).statusCode).toBe(404);
  });

  it('answers 304 while the wiki is unchanged, and refreshes after an edit', async () => {
    const ctx = await setup(uniqueSuffix());
    await app.inject({
      method: 'PUT',
      url: `${ctx.base}/publication`,
      headers: ctx.headers,
      payload: { slug: ctx.slug, access: 'public' },
    });

    const request = (headers: Record<string, string> = {}) =>
      page(ctx.slug, 'guides/premiers-pas', headers);
    const first = await app.inject(request());
    const etag = String(first.headers.etag);
    expect(etag).toMatch(/^W\//);

    const unchanged = await app.inject(request({ 'if-none-match': etag }));
    expect(unchanged.statusCode).toBe(304);

    await database
      .updateTable('documents')
      .set({
        revision: '999999',
        content: JSON.stringify({
          type: 'rich_text',
          blocks: {
            b: {
              id: 'b',
              type: 'paragraph',
              parentId: ctx.pageId,
              index: 'a0',
              content: [{ type: 'text', text: 'Nouvelle version' }],
            },
          },
        }),
      })
      .where('id', '=', ctx.pageId)
      .execute();

    const changed = await app.inject(request({ 'if-none-match': etag }));
    expect(changed.statusCode).toBe(200);
    expect(JSON.stringify(changed.json().blocks)).toContain('Nouvelle version');
  });

  it('keeps link readers in when the wiki is saved again', async () => {
    const ctx = await setup(uniqueSuffix());
    const publish = await app.inject({
      method: 'PUT',
      url: `${ctx.base}/publication`,
      headers: ctx.headers,
      payload: { access: 'link' },
    });
    const internal: string = publish.json().slug;
    const link = await app.inject({
      method: 'POST',
      url: `${ctx.base}/publication/link`,
      headers: ctx.headers,
    });
    const headers = { 'x-wiki-token': tokenOf(link.json().linkUrl) };

    const again = await app.inject({
      method: 'PUT',
      url: `${ctx.base}/publication`,
      headers: ctx.headers,
      payload: { access: 'link', colors: { accent: '#ff5500' } },
    });
    expect(again.json().slug).toBe(internal);

    expect((await app.inject(site(internal, headers))).statusCode).toBe(200);
  });

  it('stops serving a disabled workspace and frees a deleted wiki address', async () => {
    const ctx = await setup(uniqueSuffix());
    await app.inject({
      method: 'PUT',
      url: `${ctx.base}/publication`,
      headers: ctx.headers,
      payload: { slug: ctx.slug, access: 'public' },
    });
    expect((await app.inject(site(ctx.slug))).statusCode).toBe(200);

    await database
      .updateTable('workspaces')
      .set({ status: WorkspaceStatus.Inactive })
      .where('id', '=', ctx.workspace.id)
      .execute();
    expect((await app.inject(site(ctx.slug))).statusCode).toBe(404);

    await deleteWikiPublication(ctx.wikiId);
    const publication = await database
      .selectFrom('wiki_publications')
      .selectAll()
      .where('slug', '=', ctx.slug)
      .executeTakeFirst();
    expect(publication).toBeUndefined();
  });

  it('keeps old paths working after the address changes or a republication', async () => {
    const ctx = await setup(uniqueSuffix());
    const publish = (slug: string) =>
      app.inject({
        method: 'PUT',
        url: `${ctx.base}/publication`,
        headers: ctx.headers,
        payload: { slug, access: 'public' },
      });
    const rename = (name: string) =>
      updateNode({
        nodeId: ctx.pageId,
        userId: ctx.user.id,
        workspaceId: ctx.workspace.id,
        updater(attributes) {
          if (attributes.type !== 'page') {
            throw new Error('Not a page');
          }
          attributes.name = name;
          return attributes;
        },
      });

    await publish(ctx.slug);
    await app.inject(site(ctx.slug));

    const newSlug = `${ctx.slug}-v2`;
    await publish(newSlug);
    await app.inject(page(newSlug, ''));
    await rename('Démarrage');

    const afterSlugChange = await app.inject(
      page(newSlug, 'guides/premiers-pas')
    );
    expect(afterSlugChange.statusCode).toBe(200);
    expect(afterSlugChange.json().path).toBe('guides/demarrage');

    // Unpublish then publish again at the same address.
    await app.inject({
      method: 'DELETE',
      url: `${ctx.base}/publication`,
      headers: ctx.headers,
    });
    await publish(newSlug);
    await app.inject(page(newSlug, ''));
    await rename('Mise en route');

    const afterRepublish = await app.inject(page(newSlug, 'guides/demarrage'));
    expect(afterRepublish.statusCode).toBe(200);
    expect(afterRepublish.json().path).toBe('guides/mise-en-route');
  });

  it('starts a new access link after the wiki was public', async () => {
    const ctx = await setup(uniqueSuffix());
    const publish = (access: 'link' | 'public') =>
      app.inject({
        method: 'PUT',
        url: `${ctx.base}/publication`,
        headers: ctx.headers,
        payload: { slug: ctx.slug, access },
      });

    await publish('link');
    const link = await app.inject({
      method: 'POST',
      url: `${ctx.base}/publication/link`,
      headers: ctx.headers,
    });
    const headers = { 'x-wiki-token': tokenOf(link.json().linkUrl) };

    await publish('public');
    const back = await publish('link');
    expect(back.json().hasLink).toBe(false);

    expect((await app.inject(site(ctx.slug, headers))).statusCode).toBe(404);
  });
});
