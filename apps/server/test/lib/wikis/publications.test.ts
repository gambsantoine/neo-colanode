import { FastifyRequest } from 'fastify';
import { sha256 } from 'js-sha256';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { generateId, IdType } from '@colanode/core';
import { SelectWikiPublication } from '@colanode/server/data/schema';
import {
  buildWikiLinkUrl,
  buildWikiReaderPath,
  buildWikiWebBaseUrl,
  generateWikiLinkToken,
  mapWikiPublication,
  parseWikiLinkToken,
  verifyWikiLinkToken,
} from '@colanode/server/lib/wikis/publications';

const mockConfig = vi.hoisted(() => ({
  pathPrefix: undefined as string | undefined,
  publicUrl: undefined as string | undefined,
  web: undefined as { domain: string; protocol: string } | undefined,
}));

vi.mock('@colanode/server/lib/config', () => ({ config: mockConfig }));

const wikiId = generateId(IdType.Wiki);

const publication = (
  overrides: Partial<SelectWikiPublication> = {}
): SelectWikiPublication => ({
  wiki_id: wikiId,
  workspace_id: 'ws',
  slug: 'docs',
  access: 'public',
  home_node_id: null,
  accent_color: null,
  background_color: null,
  text_color: null,
  link_token_hash: null,
  link_token_salt: null,
  created_at: new Date('2026-01-02T03:04:05.000Z'),
  created_by: 'user',
  updated_at: null,
  updated_by: null,
  ...overrides,
});

const request = (values: {
  protocol?: string;
  hostname?: string;
  port?: number;
}): FastifyRequest =>
  ({
    protocol: 'https',
    hostname: 'example.com',
    port: 443,
    ...values,
  }) as unknown as FastifyRequest;

beforeEach(() => {
  mockConfig.pathPrefix = undefined;
  mockConfig.publicUrl = undefined;
  mockConfig.web = undefined;
});

describe('wiki link tokens', () => {
  it('uses a 28 characters wiki id', () => {
    expect(wikiId).toHaveLength(28);
  });

  it('generates a token that parses back to its wiki and verifies', () => {
    const { token, salt, hash } = generateWikiLinkToken(wikiId);
    expect(token.startsWith(`cwl_${wikiId}`)).toBe(true);

    const parsed = parseWikiLinkToken(token);
    expect(parsed?.wikiId).toBe(wikiId);
    expect(parsed?.secret).toHaveLength(64);
    expect(sha256(parsed!.secret + salt)).toBe(hash);

    const pub = publication({ link_token_hash: hash, link_token_salt: salt });
    expect(verifyWikiLinkToken(pub, token)).toBe(true);
  });

  it('generates distinct tokens', () => {
    const a = generateWikiLinkToken(wikiId);
    const b = generateWikiLinkToken(wikiId);
    expect(a.token).not.toBe(b.token);
    expect(a.salt).not.toBe(b.salt);
  });

  it('rejects tokens with a wrong prefix', () => {
    const { token } = generateWikiLinkToken(wikiId);
    expect(parseWikiLinkToken(token.replace('cwl_', 'xxx_'))).toBeNull();
    expect(parseWikiLinkToken('')).toBeNull();
  });

  it('rejects tokens with a too short id or secret', () => {
    expect(parseWikiLinkToken('cwl_short')).toBeNull();
    expect(parseWikiLinkToken(`cwl_${wikiId}${'a'.repeat(31)}`)).toBeNull();
    expect(parseWikiLinkToken(`cwl_${wikiId}${'a'.repeat(32)}`)).toEqual({
      wikiId,
      secret: 'a'.repeat(32),
    });
  });

  describe('verifyWikiLinkToken', () => {
    const { token, salt, hash } = generateWikiLinkToken(wikiId);
    const withLink = publication({
      link_token_hash: hash,
      link_token_salt: salt,
    });

    it('rejects a missing token', () => {
      expect(verifyWikiLinkToken(withLink, null)).toBe(false);
      expect(verifyWikiLinkToken(withLink, undefined)).toBe(false);
      expect(verifyWikiLinkToken(withLink, '')).toBe(false);
    });

    it('rejects when the publication has no link hash or salt', () => {
      expect(
        verifyWikiLinkToken(publication({ link_token_salt: salt }), token)
      ).toBe(false);
      expect(
        verifyWikiLinkToken(publication({ link_token_hash: hash }), token)
      ).toBe(false);
    });

    it('rejects an unparsable token', () => {
      expect(verifyWikiLinkToken(withLink, 'garbage')).toBe(false);
    });

    it('rejects a token for another wiki', () => {
      const other = generateId(IdType.Wiki);
      const secret = parseWikiLinkToken(token)!.secret;
      expect(verifyWikiLinkToken(withLink, `cwl_${other}${secret}`)).toBe(
        false
      );
    });

    it('rejects a token with a wrong secret', () => {
      const forged = `cwl_${wikiId}${'0'.repeat(64)}`;
      expect(verifyWikiLinkToken(withLink, forged)).toBe(false);
    });

    it('rejects a token after the link was regenerated', () => {
      const next = generateWikiLinkToken(wikiId);
      const regenerated = publication({
        link_token_hash: next.hash,
        link_token_salt: next.salt,
      });
      expect(verifyWikiLinkToken(regenerated, token)).toBe(false);
      expect(verifyWikiLinkToken(regenerated, next.token)).toBe(true);
    });
  });
});

describe('buildWikiWebBaseUrl', () => {
  it('uses the configured web app address', () => {
    mockConfig.web = { domain: 'colanode.example.com', protocol: 'https' };
    expect(
      buildWikiWebBaseUrl(
        request({ protocol: 'http', hostname: 'api.internal', port: 3000 })
      )
    ).toBe('https://colanode.example.com');
  });

  it('falls back to the server address without a web app configured', () => {
    expect(
      buildWikiWebBaseUrl(
        request({ protocol: 'https', hostname: 'example.com', port: 443 })
      )
    ).toBe('https://example.com');
    expect(
      buildWikiWebBaseUrl(
        request({ protocol: 'http', hostname: 'localhost', port: 3000 })
      )
    ).toBe('http://localhost:3000');
  });

  it('appends the path prefix of the server when it is the fallback', () => {
    mockConfig.pathPrefix = 'colanode';
    expect(
      buildWikiWebBaseUrl(
        request({ protocol: 'https', hostname: 'example.com', port: 8443 })
      )
    ).toBe('https://example.com:8443/colanode');
  });

  it('prefers the configured public address over the Host header', () => {
    mockConfig.publicUrl = 'https://api.example.com/';
    mockConfig.pathPrefix = 'colanode';
    expect(
      buildWikiWebBaseUrl(
        request({ protocol: 'http', hostname: 'attacker.test', port: 80 })
      )
    ).toBe('https://api.example.com/colanode');
  });
});

describe('buildWikiReaderPath', () => {
  it('builds the path of the wiki in the web app, without the server prefix', () => {
    expect(buildWikiReaderPath('docs')).toBe('/wiki/docs');
    mockConfig.pathPrefix = 'app';
    expect(buildWikiReaderPath('docs')).toBe('/wiki/docs');
  });
});

describe('buildWikiLinkUrl', () => {
  it('points the access link at the web app', () => {
    mockConfig.web = { domain: 'colanode.example.com', protocol: 'https' };
    const { token } = generateWikiLinkToken(wikiId);
    expect(buildWikiLinkUrl(request({}), token)).toBe(
      `https://colanode.example.com/wiki/_/s/${token}`
    );
  });
});

describe('mapWikiPublication', () => {
  it('maps a publication without link nor update', () => {
    expect(mapWikiPublication(publication(), 'https://x.test/p')).toEqual({
      wikiId,
      slug: 'docs',
      access: 'public',
      homeNodeId: null,
      colors: { accent: null, background: null, text: null },
      url: 'https://x.test/p/wiki/docs',
      hasLink: false,
      createdAt: '2026-01-02T03:04:05.000Z',
      updatedAt: null,
    });
  });

  it('maps a publication with a link and an update date', () => {
    const output = mapWikiPublication(
      publication({
        access: 'link',
        home_node_id: 'home',
        link_token_hash: 'h',
        link_token_salt: 's',
        updated_at: new Date('2026-03-04T00:00:00.000Z'),
      }),
      'http://localhost:3000'
    );
    expect(output).toMatchObject({
      access: 'link',
      homeNodeId: 'home',
      hasLink: true,
      updatedAt: '2026-03-04T00:00:00.000Z',
    });
  });
});

describe('wiki colors', () => {
  it('maps the chosen colors of a publication', () => {
    const output = mapWikiPublication(
      publication({
        accent_color: '#ff0000',
        background_color: '#111111',
        text_color: null,
      }),
      'http://localhost:3000'
    );
    expect(output.colors).toEqual({
      accent: '#ff0000',
      background: '#111111',
      text: null,
    });
  });
});
