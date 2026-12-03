import { sha256 } from 'js-sha256';

import {
  FileStatus,
  NodeAttributes,
  RichTextContent,
  WikiBlock,
  WikiChildRef,
  WikiFileRef,
} from '@colanode/core';
import { database } from '@colanode/server/data/database';
import { redis } from '@colanode/server/data/redis';
import {
  SelectNode,
  SelectWikiPublication,
} from '@colanode/server/data/schema';
import {
  computeWikiTree,
  WikiTree,
  WikiTreeNode,
} from '@colanode/server/lib/wikis/paths';
import {
  BlockRenderContext,
  INLINE_IMAGE_TYPES,
  renderDocumentBlocks,
  WikiHeading,
} from '@colanode/server/lib/wikis/render-blocks';

// Node types read from the database for a public wiki. Anything else
// (channels, messages...) never leaves the server.
const PUBLIC_NODE_TYPES = [
  'wiki',
  'page',
  'category',
  'folder',
  'file',
] as const;

export interface PublishedWiki {
  publication: SelectWikiPublication;
  wiki: SelectNode;
  nodes: Map<string, SelectNode>;
  tree: WikiTree;
}

const nameOf = (node: SelectNode): string => {
  const attributes = node.attributes as { name?: string | null };
  return attributes.name?.trim() || 'Sans titre';
};

export const fetchWikiPublicationBySlug = async (slug: string) => {
  return database
    .selectFrom('wiki_publications')
    .selectAll()
    .where('slug', '=', slug)
    .executeTakeFirst();
};

export const loadPublishedWiki = async (
  publication: SelectWikiPublication
): Promise<PublishedWiki | null> => {
  const rows = await database
    .selectFrom('nodes')
    .selectAll()
    .where('root_id', '=', publication.wiki_id)
    .where('workspace_id', '=', publication.workspace_id)
    .where('type', 'in', [...PUBLIC_NODE_TYPES])
    .execute();

  const nodes = new Map(rows.map((row) => [row.id, row]));
  const wiki = nodes.get(publication.wiki_id);
  if (!wiki || wiki.type !== 'wiki') {
    return null;
  }

  const treeNodes: WikiTreeNode[] = rows.map((row) => {
    const attributes = row.attributes as {
      name?: string;
      slug?: string | null;
      index?: string;
    };
    const parent = row.parent_id ? nodes.get(row.parent_id) : undefined;
    const parentChildren = (
      parent?.attributes as {
        children?: Record<string, { index?: string | null }>;
      }
    )?.children;

    return {
      id: row.id,
      type: row.type,
      parentId: row.parent_id,
      name: attributes.name ?? '',
      slug: attributes.slug ?? null,
      index: parentChildren?.[row.id]?.index ?? attributes.index ?? null,
    };
  });

  return {
    publication,
    wiki,
    nodes,
    tree: computeWikiTree(wiki.id, treeNodes),
  };
};

// Stores the current paths of the wiki and keeps the old ones so that links
// shared before a rename still redirect. Skipped when nothing changed.
// Redis key holding the fingerprint of the routes last written for a wiki.
// Delete it whenever `wiki_routes` is changed elsewhere, or the next sync
// would wrongly skip writing the current routes.
export const wikiRoutesCacheKey = (wikiId: string) => `wiki:routes:${wikiId}`;

export const syncWikiRoutes = async (wiki: PublishedWiki): Promise<void> => {
  const entries = [...wiki.tree.paths.entries()].sort(([a], [b]) =>
    a < b ? -1 : 1
  );
  const fingerprint = sha256(JSON.stringify(entries));
  const cacheKey = wikiRoutesCacheKey(wiki.wiki.id);

  try {
    if ((await redis.get(cacheKey)) === fingerprint) {
      return;
    }
  } catch {
    // Redis is only an optimisation here.
  }

  const now = new Date();
  await database.transaction().execute(async (trx) => {
    await trx
      .updateTable('wiki_routes')
      .set({ is_current: false })
      .where('wiki_id', '=', wiki.wiki.id)
      .execute();

    if (entries.length === 0) {
      return;
    }

    await trx
      .insertInto('wiki_routes')
      .values(
        entries.map(([nodeId, path]) => ({
          wiki_id: wiki.wiki.id,
          path,
          node_id: nodeId,
          is_current: true,
          created_at: now,
        }))
      )
      .onConflict((oc) =>
        oc.columns(['wiki_id', 'path']).doUpdateSet((eb) => ({
          node_id: eb.ref('excluded.node_id'),
          is_current: true,
        }))
      )
      .execute();

    // Old addresses only matter while their node exists: this keeps the
    // history of renames without growing forever.
    await trx
      .deleteFrom('wiki_routes')
      .where('wiki_id', '=', wiki.wiki.id)
      .where('is_current', '=', false)
      .where('node_id', 'not in', (eb) =>
        eb.selectFrom('nodes').select('id').where('root_id', '=', wiki.wiki.id)
      )
      .execute();
  });

  try {
    await redis.set(cacheKey, fingerprint, { EX: 3600 });
  } catch {
    // ignore
  }
};

export type WikiPathResolution =
  | { type: 'found'; nodeId: string }
  | { type: 'redirect'; path: string }
  | { type: 'not_found' };

export const resolveWikiPath = async (
  wiki: PublishedWiki,
  path: string
): Promise<WikiPathResolution> => {
  const nodeId = wiki.tree.nodes.get(path);
  if (nodeId) {
    return { type: 'found', nodeId };
  }

  const route = await database
    .selectFrom('wiki_routes')
    .select(['node_id'])
    .where('wiki_id', '=', wiki.wiki.id)
    .where('path', '=', path)
    .executeTakeFirst();

  const current = route ? wiki.tree.paths.get(route.node_id) : undefined;
  if (current !== undefined) {
    return { type: 'redirect', path: current };
  }

  return { type: 'not_found' };
};

// Path of a node inside the wiki ('' for the home), null when it has no
// public address.
export const wikiPath = (
  wiki: PublishedWiki,
  nodeId: string
): string | null => {
  return wiki.tree.paths.get(nodeId) ?? null;
};

export const isPublicFile = (wiki: PublishedWiki, fileId: string) => {
  const file = wiki.nodes.get(fileId);
  if (!file || file.type !== 'file') {
    return null;
  }

  const attributes = file.attributes as { status?: number };
  return attributes.status === FileStatus.Ready ? file : null;
};

export const toFileRef = (file: SelectNode): WikiFileRef => {
  const attributes = file.attributes as { mimeType?: string; size?: number };
  const mimeType = attributes.mimeType ?? '';
  return {
    id: file.id,
    name: nameOf(file),
    mimeType,
    size: attributes.size ?? 0,
    image: INLINE_IMAGE_TYPES.has(mimeType),
  };
};

// Names shown on public pages: the username comes first, so that real names
// stay inside the workspace. Older accounts without one fall back to the
// display name.
const fetchUserNames = async (
  workspaceId: string,
  userIds: string[]
): Promise<Map<string, string>> => {
  if (userIds.length === 0) {
    return new Map();
  }

  const users = await database
    .selectFrom('users')
    .select(['id', 'account_id', 'name', 'custom_name'])
    .where('workspace_id', '=', workspaceId)
    .where('id', 'in', userIds)
    .execute();

  const accountIds = [...new Set(users.map((user) => user.account_id))];
  const accounts =
    accountIds.length > 0
      ? await database
          .selectFrom('accounts')
          .select(['id', 'username'])
          .where('id', 'in', accountIds)
          .execute()
      : [];
  const usernames = new Map(
    accounts.map((account) => [account.id, account.username])
  );

  return new Map(
    users.map((user) => [
      user.id,
      usernames.get(user.account_id) || user.custom_name || user.name,
    ])
  );
};

const collectMentionTargets = (content: RichTextContent | null): string[] => {
  const targets = new Set<string>();
  for (const block of Object.values(content?.blocks ?? {})) {
    for (const leaf of block.content ?? []) {
      if (leaf.type === 'mention' && typeof leaf.attrs?.target === 'string') {
        targets.add(leaf.attrs.target);
      }
    }
  }

  return [...targets];
};

const fetchDocument = async (
  nodeId: string
): Promise<{ content: RichTextContent; updatedAt: Date | null } | null> => {
  const document = await database
    .selectFrom('documents')
    .select(['content', 'updated_at', 'created_at'])
    .where('id', '=', nodeId)
    .executeTakeFirst();

  if (!document || document.content.type !== 'rich_text') {
    return null;
  }

  return {
    content: document.content as RichTextContent,
    updatedAt: document.updated_at ?? document.created_at,
  };
};

const buildBlockContext = (
  wiki: PublishedWiki,
  users: Map<string, string>
): BlockRenderContext => ({
  nodeLink: (nodeId) => {
    const node = wiki.nodes.get(nodeId);
    const path = wikiPath(wiki, nodeId);
    return node && path !== null
      ? { path, name: nameOf(node), type: node.type }
      : null;
  },
  file: (fileId) => {
    const file = isPublicFile(wiki, fileId);
    return file ? toFileRef(file) : null;
  },
  userName: (userId) => users.get(userId) ?? null,
});

export interface WikiNodeContent {
  title: string;
  type: string;
  blocks: WikiBlock[];
  headings: WikiHeading[];
  children: WikiChildRef[];
  files: WikiFileRef[];
  updatedAt: Date | null;
  description: string | null;
}

const childRefs = (wiki: PublishedWiki, parentId: string): WikiChildRef[] =>
  (wiki.tree.children.get(parentId) ?? []).flatMap((child) => {
    const path = wikiPath(wiki, child.id);
    return path === null
      ? []
      : [{ path, name: child.name || 'Sans titre', type: child.type }];
  });

const fileRefs = (wiki: PublishedWiki, parentId: string): WikiFileRef[] =>
  [...wiki.nodes.values()]
    .filter((node) => node.parent_id === parentId && node.type === 'file')
    .map((file) => isPublicFile(wiki, file.id))
    .filter((file): file is SelectNode => file !== null)
    .map(toFileRef);

// First page directly under the wiki, used as home when none is chosen.
export const findWikiHome = (wiki: PublishedWiki): string | null => {
  const chosen = wiki.publication.home_node_id;
  if (chosen && wiki.nodes.get(chosen)?.type === 'page') {
    return chosen;
  }

  const first = (wiki.tree.children.get(wiki.wiki.id) ?? []).find(
    (child) => child.type === 'page'
  );
  return first?.id ?? null;
};

export const buildWikiNodeContent = async (
  wiki: PublishedWiki,
  nodeId: string
): Promise<WikiNodeContent> => {
  const node = wiki.nodes.get(nodeId)!;
  const attributes = node.attributes as NodeAttributes;

  // The wiki root shows its home page, or the list of sections.
  if (node.type === 'wiki') {
    const homeId = findWikiHome(wiki);
    const description =
      (attributes as { description?: string | null }).description ?? null;
    if (homeId) {
      const home = await buildWikiNodeContent(wiki, homeId);
      return { ...home, title: nameOf(node), description };
    }

    return {
      title: nameOf(node),
      type: node.type,
      blocks: [],
      headings: [],
      children: childRefs(wiki, node.id),
      files: fileRefs(wiki, node.id),
      updatedAt: node.updated_at ?? node.created_at,
      description,
    };
  }

  const document = node.type === 'page' ? await fetchDocument(node.id) : null;
  const users = await fetchUserNames(wiki.wiki.workspace_id, [
    ...collectMentionTargets(document?.content ?? null),
  ]);
  const context = buildBlockContext(wiki, users);
  const updatedAt = document?.updatedAt ?? node.updated_at ?? node.created_at;

  const rendered = document
    ? renderDocumentBlocks(node.id, document.content.blocks, context)
    : { blocks: [], headings: [] };

  return {
    title: nameOf(node),
    type: node.type,
    blocks: rendered.blocks,
    headings: rendered.headings,
    children: childRefs(wiki, node.id),
    files:
      node.type === 'category' || node.type === 'folder'
        ? fileRefs(wiki, node.id)
        : [],
    updatedAt,
    description: null,
  };
};
