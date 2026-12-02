// The wiki reader lives under /wiki. `_` is not a valid wiki address, so
// the pages below can never collide with a published wiki.
export type WikiRoute =
  | { name: 'home' }
  | { name: 'link'; token: string }
  | { name: 'reader'; slug: string; path: string };

export const isWikiPathname = (pathname: string): boolean =>
  pathname === '/wiki' || pathname.startsWith('/wiki/');

export const parseWikiRoute = (pathname: string): WikiRoute => {
  const parts = pathname
    .split('/')
    .filter(Boolean)
    .map((part) => {
      try {
        return decodeURIComponent(part);
      } catch {
        return part;
      }
    })
    .slice(1);

  if (parts.length === 0) {
    return { name: 'home' };
  }

  if (parts[0] === '_') {
    if (parts[1] === 's' && parts[2]) {
      return { name: 'link', token: parts[2] };
    }

    return { name: 'home' };
  }

  return { name: 'reader', slug: parts[0]!, path: parts.slice(1).join('/') };
};

export const readerHref = (slug: string, path = ''): string =>
  `/wiki/${slug}${path ? `/${path.split('/').map(encodeURIComponent).join('/')}` : ''}`;
