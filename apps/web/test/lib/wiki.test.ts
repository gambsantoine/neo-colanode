import { describe, expect, it } from 'vitest';

import {
  channelModel,
  categoryModel,
  colorContrast,
  databaseModel,
  isWikiColor,
  readableColorOn,
  isValidWikiSlug,
  Node,
  slugify,
  uniqueSlug,
  wikiModel,
} from '@colanode/core';

const user = {
  id: 'user1',
  role: 'collaborator' as const,
  workspaceId: 'ws1',
  accountId: 'acc1',
};

const wiki = {
  id: 'wiki1',
  type: 'wiki',
  name: 'Docs',
  parentId: null,
  rootId: 'wiki1',
  collaborators: { user1: 'admin' },
  createdAt: '2026-01-01T00:00:00.000Z',
  createdBy: 'user1',
  updatedAt: null,
  updatedBy: null,
} as Node;

describe('wiki slugs', () => {
  it('builds readable slugs from names', () => {
    expect(slugify('Premiers pas !')).toBe('premiers-pas');
    expect(slugify("L'API Réseau v2")).toBe('lapi-reseau-v2');
    expect(slugify('  --  ')).toBe('');
  });

  it('adds a suffix to duplicated slugs', () => {
    expect(uniqueSlug('install', new Set())).toBe('install');
    expect(uniqueSlug('install', new Set(['install', 'install-2']))).toBe(
      'install-3'
    );
  });

  it('validates wiki addresses', () => {
    expect(isValidWikiSlug('product-docs')).toBe(true);
    expect(isValidWikiSlug('ab')).toBe(false);
    expect(isValidWikiSlug('Docs')).toBe(false);
    expect(isValidWikiSlug('wiki')).toBe(false);
    expect(isValidWikiSlug('bad--slug')).toBe(false);
  });
});

describe('wiki node permissions', () => {
  it('lets a collaborator create a wiki they administrate', () => {
    expect(
      wikiModel.canCreate({
        user,
        tree: [],
        attributes: {
          type: 'wiki',
          name: 'Docs',
          collaborators: { user1: 'admin' },
        },
      })
    ).toBe(true);
  });

  it('refuses channels inside a wiki', () => {
    expect(
      channelModel.canCreate({
        user,
        tree: [wiki],
        attributes: { type: 'channel', name: 'Chat', parentId: 'wiki1' },
      })
    ).toBe(false);
  });

  it('allows categories directly in a wiki', () => {
    expect(
      categoryModel.canCreate({
        user,
        tree: [wiki],
        attributes: { type: 'category', name: 'Guides', parentId: 'wiki1' },
      })
    ).toBe(true);
  });

  it('refuses databases inside a wiki, in a category or directly', () => {
    const category = {
      ...wiki,
      id: 'cat1',
      type: 'category',
      parentId: 'wiki1',
    } as Node;
    for (const tree of [[wiki], [wiki, category]]) {
      expect(
        databaseModel.canCreate({
          user,
          tree,
          attributes: {
            type: 'database',
            name: 'Tasks',
            parentId: tree.at(-1)!.id,
            fields: {},
          },
        })
      ).toBe(false);
    }
  });

  it('still allows databases in a space', () => {
    const space = {
      ...wiki,
      id: 'space1',
      type: 'space',
      collaborators: { user1: 'admin' },
    } as Node;
    expect(
      databaseModel.canCreate({
        user,
        tree: [space],
        attributes: {
          type: 'database',
          name: 'Tasks',
          parentId: 'space1',
          fields: {},
        },
      })
    ).toBe(true);
  });
});

describe('wiki colors', () => {
  it('only accepts #rrggbb', () => {
    expect(isWikiColor('#aBc123')).toBe(true);
    for (const value of ['#abc', 'red', '#12345g', null, 12, '#1234567']) {
      expect(isWikiColor(value)).toBe(false);
    }
  });

  it('measures the contrast like WCAG', () => {
    expect(colorContrast('#000000', '#ffffff')).toBeCloseTo(21, 0);
    expect(colorContrast('#777777', '#777777')).toBe(1);
    // Order does not matter.
    expect(colorContrast('#336699', '#ffffff')).toBeCloseTo(
      colorContrast('#ffffff', '#336699'),
      5
    );
  });

  it('picks black or white text for a background', () => {
    expect(readableColorOn('#ffffff')).toBe('#000000');
    expect(readableColorOn('#ffeb3b')).toBe('#000000');
    expect(readableColorOn('#101820')).toBe('#ffffff');
    expect(readableColorOn('#1d4ed8')).toBe('#ffffff');
  });
});
