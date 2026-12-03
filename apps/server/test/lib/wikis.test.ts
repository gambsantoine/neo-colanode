import { describe, expect, it } from 'vitest';

import {
  computeWikiTree,
  normalizeWikiPath,
} from '@colanode/server/lib/wikis/paths';
import {
  generateWikiLinkToken,
  parseWikiLinkToken,
} from '@colanode/server/lib/wikis/publications';

describe('wiki paths', () => {
  const nodes = [
    {
      id: 'cat',
      type: 'category',
      parentId: 'wiki',
      name: 'Guides',
      index: 'a1',
    },
    {
      id: 'p1',
      type: 'page',
      parentId: 'cat',
      name: 'Installation',
      index: null,
    },
    {
      id: 'p2',
      type: 'page',
      parentId: 'cat',
      name: 'Installation',
      index: null,
    },
    {
      id: 'p3',
      type: 'page',
      parentId: 'wiki',
      name: 'Accueil',
      index: 'a0',
      slug: 'home',
    },
    { id: 'p4', type: 'page', parentId: 'p3', name: 'Sous page' },
    { id: 'f', type: 'file', parentId: 'p3', name: 'x.png' },
  ];

  it('builds nested readable paths', () => {
    const tree = computeWikiTree('wiki', nodes);
    expect(tree.paths.get('wiki')).toBe('');
    expect(tree.paths.get('p3')).toBe('home');
    expect(tree.paths.get('p4')).toBe('home/sous-page');
    expect(tree.paths.get('cat')).toBe('guides');
    expect(tree.paths.get('p1')).toBe('guides/installation');
    expect(tree.paths.get('p2')).toBe('guides/installation-2');
    expect(tree.paths.has('f')).toBe(false);
    expect(tree.nodes.get('guides/installation-2')).toBe('p2');
  });

  it('orders siblings by their index', () => {
    const tree = computeWikiTree('wiki', nodes);
    expect(tree.children.get('wiki')?.map((node) => node.id)).toEqual([
      'p3',
      'cat',
    ]);
  });

  it('normalizes requested paths', () => {
    expect(normalizeWikiPath('/Guides//Installation/')).toBe(
      'guides/installation'
    );
    expect(normalizeWikiPath(undefined)).toBe('');
  });
});

describe('wiki access links', () => {
  it('round-trips a link token', () => {
    const wikiId = '01jz8n2k3m4p5q6r7s8t9v0w1xwk';
    const { token } = generateWikiLinkToken(wikiId);
    expect(parseWikiLinkToken(token)?.wikiId).toBe(wikiId);
    expect(parseWikiLinkToken('nope')).toBeNull();
  });
});
