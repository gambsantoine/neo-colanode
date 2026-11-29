import { describe, expect, it } from 'vitest';

import {
  isWikiPathname,
  parseWikiRoute,
  readerHref,
} from '@colanode/web/wiki/routes';

describe('isWikiPathname', () => {
  it('only matches /wiki and what is under it', () => {
    expect(isWikiPathname('/wiki')).toBe(true);
    expect(isWikiPathname('/wiki/docs/page')).toBe(true);
    expect(isWikiPathname('/')).toBe(false);
    expect(isWikiPathname('/wikis')).toBe(false);
    expect(isWikiPathname('/workspaces/wiki')).toBe(false);
  });
});

describe('parseWikiRoute', () => {
  it('opens the landing page on /wiki', () => {
    expect(parseWikiRoute('/wiki')).toEqual({ name: 'home' });
    expect(parseWikiRoute('/wiki/')).toEqual({ name: 'home' });
  });

  it('reads the wiki address and the page path', () => {
    expect(parseWikiRoute('/wiki/docs')).toEqual({
      name: 'reader',
      slug: 'docs',
      path: '',
    });
    expect(parseWikiRoute('/wiki/docs/guides/premiers%20pas')).toEqual({
      name: 'reader',
      slug: 'docs',
      path: 'guides/premiers pas',
    });
  });

  it('routes the access link under `_`, which is not a valid wiki address', () => {
    expect(parseWikiRoute('/wiki/_/formulaires')).toEqual({ name: 'home' });
    expect(parseWikiRoute('/wiki/_/s/cwl_abc')).toEqual({
      name: 'link',
      token: 'cwl_abc',
    });
    expect(parseWikiRoute('/wiki/_/unknown')).toEqual({ name: 'home' });
    expect(parseWikiRoute('/wiki/_/s')).toEqual({ name: 'home' });
  });

  it('keeps malformed encodings as they are', () => {
    expect(parseWikiRoute('/wiki/docs/100%')).toMatchObject({ path: '100%' });
  });
});

describe('readerHref', () => {
  it('builds the address of a page, encoding each segment', () => {
    expect(readerHref('docs')).toBe('/wiki/docs');
    expect(readerHref('docs', '')).toBe('/wiki/docs');
    expect(readerHref('docs', 'guides/a b')).toBe('/wiki/docs/guides/a%20b');
  });
});
