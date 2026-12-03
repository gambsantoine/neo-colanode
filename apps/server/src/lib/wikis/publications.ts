import { timingSafeEqual } from 'node:crypto';

import { FastifyRequest } from 'fastify';
import { sha256 } from 'js-sha256';

import { WikiColors, WikiPublicationOutput } from '@colanode/core';
import { SelectWikiPublication } from '@colanode/server/data/schema';
import { config } from '@colanode/server/lib/config';
import { generateUrl } from '@colanode/server/lib/fastify';
import { uuid } from '@colanode/server/lib/utils';

const WIKI_LINK_TOKEN_PREFIX = 'cwl_';

// A wiki shared by link has no chosen address: it only needs a unique one
// internally. It is never shown and gives no access without the secret.
export const generateInternalWikiSlug = (): string =>
  `lien-${uuid().replace(/-/g, '').slice(0, 20)}`;
const ID_LENGTH = 28;

export const generateWikiLinkToken = (wikiId: string) => {
  const salt = uuid();
  const secret = uuid().replace(/-/g, '') + uuid().replace(/-/g, '');
  const hash = sha256(secret + salt);
  const token = WIKI_LINK_TOKEN_PREFIX + wikiId + secret;

  return { token, salt, hash };
};

export const parseWikiLinkToken = (
  token: string
): { wikiId: string; secret: string } | null => {
  if (!token.startsWith(WIKI_LINK_TOKEN_PREFIX)) {
    return null;
  }

  const rest = token.slice(WIKI_LINK_TOKEN_PREFIX.length);
  const wikiId = rest.slice(0, ID_LENGTH);
  const secret = rest.slice(ID_LENGTH);
  if (wikiId.length !== ID_LENGTH || secret.length < 32) {
    return null;
  }

  return { wikiId, secret };
};

export const verifyWikiLinkToken = (
  publication: SelectWikiPublication,
  token: string | null | undefined
): boolean => {
  if (!token || !publication.link_token_hash || !publication.link_token_salt) {
    return false;
  }

  const parsed = parseWikiLinkToken(token);
  if (!parsed || parsed.wikiId !== publication.wiki_id) {
    return false;
  }

  const expected = Buffer.from(publication.link_token_hash);
  const actual = Buffer.from(
    sha256(parsed.secret + publication.link_token_salt)
  );
  return expected.length === actual.length && timingSafeEqual(expected, actual);
};

// Address of the web app that shows the published wikis: the configured
// web domain, otherwise the server address (single-host installs).
export const buildWikiWebBaseUrl = (request: FastifyRequest): string => {
  if (config.web) {
    return `${config.web.protocol}://${config.web.domain}`;
  }

  return generateUrl(request, '');
};

// Path of a published wiki in the web app.
export const buildWikiReaderPath = (slug: string): string => `/wiki/${slug}`;

// Address that gives access to a wiki published by link.
export const buildWikiLinkUrl = (
  request: FastifyRequest,
  token: string
): string => `${buildWikiWebBaseUrl(request)}/wiki/_/s/${token}`;

export const mapWikiColors = (
  publication: SelectWikiPublication
): WikiColors => ({
  accent: publication.accent_color,
  background: publication.background_color,
  text: publication.text_color,
});

export const mapWikiPublication = (
  publication: SelectWikiPublication,
  baseUrl: string
): WikiPublicationOutput => {
  return {
    wikiId: publication.wiki_id,
    slug: publication.slug,
    access: publication.access,
    homeNodeId: publication.home_node_id,
    colors: mapWikiColors(publication),
    url: `${baseUrl}/wiki/${publication.slug}`,
    hasLink: publication.link_token_hash !== null,
    createdAt: publication.created_at.toISOString(),
    updatedAt: publication.updated_at?.toISOString() ?? null,
  };
};
