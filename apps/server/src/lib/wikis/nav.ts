import { WikiChildRef, WikiNavItem } from '@colanode/core';
import {
  findWikiHome,
  PublishedWiki,
  wikiPath,
} from '@colanode/server/lib/wikis/service';

const NAV_TYPES = new Set(['page', 'category', 'folder']);
const MAX_NAV_DEPTH = 4;

// Navigation tree of the wiki. Categories are section titles.
export const buildWikiNav = (wiki: PublishedWiki): WikiNavItem[] => {
  const visit = (parentId: string, depth: number): WikiNavItem[] => {
    if (depth > MAX_NAV_DEPTH) {
      return [];
    }

    return (wiki.tree.children.get(parentId) ?? []).flatMap((child) => {
      const path = wikiPath(wiki, child.id);
      if (!NAV_TYPES.has(child.type) || path === null) {
        return [];
      }

      return [
        {
          path,
          name: child.name || 'Sans titre',
          type: child.type,
          children: visit(child.id, depth + 1),
        },
      ];
    });
  };

  return visit(wiki.wiki.id, 0);
};

// Nodes of the navigation in reading order (categories are not pages).
export const flattenWikiNav = (wiki: PublishedWiki): string[] => {
  const order: string[] = [];
  const visit = (parentId: string, depth: number) => {
    if (depth > MAX_NAV_DEPTH) {
      return;
    }

    for (const child of wiki.tree.children.get(parentId) ?? []) {
      if (!NAV_TYPES.has(child.type)) {
        continue;
      }

      if (child.type !== 'category') {
        order.push(child.id);
      }

      visit(child.id, depth + 1);
    }
  };

  visit(wiki.wiki.id, 0);
  return order;
};

// Previous and next pages of a node in reading order.
export const getWikiPager = (
  wiki: PublishedWiki,
  nodeId: string
): { previous: WikiChildRef | null; next: WikiChildRef | null } => {
  const order = flattenWikiNav(wiki);
  const isRoot = nodeId === wiki.wiki.id;
  // The root shows the home page: the pager continues after it.
  const homeId = isRoot ? findWikiHome(wiki) : null;
  const index = order.indexOf(homeId ?? nodeId);
  if (index === -1 && !isRoot) {
    return { previous: null, next: null };
  }

  const ref = (id: string | null | undefined): WikiChildRef | null => {
    const node = id ? wiki.tree.byId.get(id) : undefined;
    const path = id ? wikiPath(wiki, id) : null;
    return node && path !== null
      ? { path, name: node.name || 'Sans titre', type: node.type }
      : null;
  };

  return {
    previous: !isRoot && index > 0 ? ref(order[index - 1]) : null,
    next: ref(index === -1 ? order[0] : order[index + 1]),
  };
};
