import { FastifyPluginCallback, FastifyReply, FastifyRequest } from 'fastify';

import {
  isValidWikiSlug,
  WikiAccessResolveOutput,
  WikiPageOutput,
  WikiSiteOutput,
} from '@colanode/core';
import { database } from '@colanode/server/data/database';
import { SelectWikiPublication } from '@colanode/server/data/schema';
import { createLogger } from '@colanode/server/lib/logger';
import { isPublicIpRateLimited } from '@colanode/server/lib/rate-limits';
import { storage } from '@colanode/server/lib/storage';
import { buildWikiNav, getWikiPager } from '@colanode/server/lib/wikis/nav';
import { normalizeWikiPath } from '@colanode/server/lib/wikis/paths';
import {
  mapWikiColors,
  parseWikiLinkToken,
  verifyWikiLinkToken,
} from '@colanode/server/lib/wikis/publications';
import {
  getPublicationBySlug,
  getReadableWiki,
  getWikiNodeRender,
  ReadableWiki,
} from '@colanode/server/lib/wikis/readable';
import { INLINE_IMAGE_TYPES } from '@colanode/server/lib/wikis/render-blocks';
import {
  findWikiHome,
  isPublicFile,
  resolveWikiPath,
  toFileRef,
  wikiPath,
} from '@colanode/server/lib/wikis/service';

const logger = createLogger('server:wiki');

// Readers of a wiki published by link send the secret in this header (the
// web app keeps it per wiki): there is no cookie, the web app and the
// server can live on different domains.
export const WIKI_TOKEN_HEADER = 'x-wiki-token';

const sendNotFound = (reply: FastifyReply) => {
  return reply.code(404).send({
    code: 'wiki_not_found',
    message:
      'This page does not exist, is no longer published, or needs an access link.',
  });
};

const setCacheHeaders = (
  reply: FastifyReply,
  publication: SelectWikiPublication,
  maxAge = 0
) => {
  const scope = publication.access === 'public' ? 'public' : 'private';
  reply.header(
    'Cache-Control',
    maxAge > 0 ? `${scope}, max-age=${maxAge}` : `${scope}, no-cache`
  );
  reply.header('X-Content-Type-Options', 'nosniff');
};

const readToken = (request: FastifyRequest): string | null => {
  const value = request.headers[WIKI_TOKEN_HEADER];
  return typeof value === 'string' && value.length > 0 ? value : null;
};

const hasReaderAccess = (
  request: FastifyRequest,
  publication: SelectWikiPublication
): boolean => {
  if (publication.access === 'public') {
    return true;
  }

  return verifyWikiLinkToken(publication, readToken(request));
};

// Loads a published wiki the reader may see, or null (answered as 404 so
// that private wikis are not revealed).
const loadReadableWiki = async (
  request: FastifyRequest,
  slug: string,
  reuse = false
): Promise<ReadableWiki | null> => {
  if (!isValidWikiSlug(slug)) {
    return null;
  }

  const publication = await getPublicationBySlug(slug, reuse);
  if (!publication || !hasReaderAccess(request, publication)) {
    return null;
  }

  return getReadableWiki(publication, reuse);
};

const isRateLimitedSafely = async (
  check: (ip: string) => Promise<boolean>,
  ip: string
): Promise<boolean> => {
  try {
    return await check(ip);
  } catch (error) {
    // Readers keep access when Redis is unavailable.
    logger.warn(error, 'Rate limit unavailable for public wiki');
    return false;
  }
};

type WikiParams = { slug: string };

export const wikiPublicRoutes: FastifyPluginCallback = (instance, _, done) => {
  instance.addHook('onRequest', async (request, reply) => {
    if (await isRateLimitedSafely(isPublicIpRateLimited, request.client.ip)) {
      return reply
        .code(429)
        .send({ code: 'too_many_requests', message: 'Too many requests.' });
    }
  });

  // Finds the wiki an access link opens, so that a pasted link is enough.
  instance.post<{ Body: { token?: unknown } }>(
    '/public/wikis/access/resolve',
    async (request, reply) => {
      const token =
        typeof request.body?.token === 'string' ? request.body.token : '';
      const parsed = parseWikiLinkToken(token);
      if (!parsed) {
        return sendNotFound(reply);
      }

      const publication = await database
        .selectFrom('wiki_publications')
        .selectAll()
        .where('wiki_id', '=', parsed.wikiId)
        .executeTakeFirst();

      if (!publication || !verifyWikiLinkToken(publication, token)) {
        return sendNotFound(reply);
      }

      reply.header('Cache-Control', 'no-store');
      const output: WikiAccessResolveOutput = { slug: publication.slug };
      return output;
    }
  );

  // Wiki information and navigation. Also tells the reader whether its
  // access link (if any) is accepted.
  instance.get<{ Params: WikiParams }>(
    '/public/wikis/:slug',
    async (request, reply) => {
      const entry = await loadReadableWiki(request, request.params.slug);
      if (!entry) {
        return sendNotFound(reply);
      }

      const { wiki } = entry;
      const attributes = wiki.wiki.attributes as {
        name?: string;
        description?: string | null;
      };
      const homeId = findWikiHome(wiki);

      setCacheHeaders(reply, wiki.publication);
      const output: WikiSiteOutput = {
        slug: wiki.publication.slug,
        title: attributes.name?.trim() || 'Wiki',
        description: attributes.description ?? null,
        access: wiki.publication.access,
        colors: mapWikiColors(wiki.publication),
        homePath: homeId ? (wikiPath(wiki, homeId) ?? null) : null,
        nav: buildWikiNav(wiki),
      };
      return output;
    }
  );

  instance.get<{ Params: WikiParams; Querystring: { path?: string } }>(
    '/public/wikis/:slug/page',
    async (request, reply) => {
      const entry = await loadReadableWiki(request, request.params.slug);
      if (!entry) {
        return sendNotFound(reply);
      }

      const { wiki } = entry;
      const requested = normalizeWikiPath(request.query.path);
      const resolution = await resolveWikiPath(wiki, requested);
      if (resolution.type === 'not_found') {
        return sendNotFound(reply);
      }

      // The page moved since the link was shared: the reader updates its
      // address with the path returned here.
      const path =
        resolution.type === 'redirect'
          ? resolution.path
          : (wikiPath(wiki, resolution.nodeId) ?? '');
      const nodeId =
        resolution.type === 'redirect'
          ? wiki.tree.nodes.get(resolution.path)!
          : resolution.nodeId;

      // Unchanged page: the browser keeps its copy. The build time is part
      // of the tag so that refreshed user names reach returning readers.
      const render = await getWikiNodeRender(entry, nodeId);
      const etag = `W/"${entry.version}-${nodeId}-${render.at}"`;
      reply.header('ETag', etag);
      setCacheHeaders(reply, wiki.publication);
      if (request.headers['if-none-match'] === etag) {
        return reply.code(304).send();
      }

      const content = render.content;
      const output: WikiPageOutput = {
        path,
        nodeId,
        type: content.type,
        title: content.title,
        description: content.description,
        updatedAt: content.updatedAt?.toISOString() ?? null,
        headings: content.headings,
        blocks: content.blocks,
        children: content.children,
        files: content.files,
        ...getWikiPager(wiki, nodeId),
      };
      return output;
    }
  );

  instance.get<{ Params: { slug: string; fileId: string; name: string } }>(
    '/public/wikis/:slug/files/:fileId/:name',
    async (request, reply) => {
      const entry = await loadReadableWiki(request, request.params.slug, true);
      const wiki = entry?.wiki ?? null;
      const file = wiki ? isPublicFile(wiki, request.params.fileId) : null;
      if (!wiki || !file) {
        return sendNotFound(reply);
      }

      const upload = await database
        .selectFrom('uploads')
        .selectAll()
        .where('file_id', '=', file.id)
        .where('root_id', '=', wiki.wiki.id)
        .executeTakeFirst();

      if (!upload || !upload.uploaded_at) {
        return sendNotFound(reply);
      }

      try {
        const { stream } = await storage.download(upload.path);
        const ref = toFileRef(file);
        const inline = INLINE_IMAGE_TYPES.has(ref.mimeType);

        // Only common images are displayed. Everything else, SVG included,
        // is served as a download and never rendered.
        reply.header(
          'Content-Type',
          inline ? ref.mimeType : 'application/octet-stream'
        );
        reply.header(
          'Content-Disposition',
          `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(ref.name)}`
        );
        reply.header('Content-Security-Policy', "default-src 'none'; sandbox");
        setCacheHeaders(reply, wiki.publication, 300);
        return reply.send(stream);
      } catch {
        return sendNotFound(reply);
      }
    }
  );

  done();
};
