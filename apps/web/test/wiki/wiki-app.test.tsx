import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { WikiPageOutput, WikiSiteOutput } from '@colanode/core';
import { WikiApp } from '@colanode/web/wiki/wiki-app';

import { customRender, screen, waitFor } from '../test-utils';

const TOKEN = `cwl_${'a1'.repeat(30)}`;

const site: WikiSiteOutput = {
  slug: 'docs',
  title: 'Product Docs',
  description: null,
  access: 'public',
  colors: { accent: null, background: null, text: null },
  homePath: 'start',
  nav: [
    { path: 'start', name: 'Start', type: 'page', children: [] },
    {
      path: 'guides',
      name: 'Guides',
      type: 'category',
      children: [
        { path: 'guides/install', name: 'Install', type: 'page', children: [] },
      ],
    },
  ],
};

const page = (overrides: Partial<WikiPageOutput> = {}): WikiPageOutput => ({
  path: '',
  nodeId: 'n1',
  type: 'page',
  title: 'Start',
  description: null,
  updatedAt: '2026-02-01T00:00:00.000Z',
  headings: [
    { id: 'one', level: 2, text: 'One' },
    { id: 'two', level: 2, text: 'Two' },
  ],
  blocks: [
    {
      type: 'heading',
      id: 'h1',
      attrs: { level: 2, anchor: 'one' },
      content: [{ text: 'One' }],
    },
    {
      type: 'paragraph',
      id: 'p1',
      content: [
        { text: '<img src=x onerror=alert(1)>' },
        { text: ' bold', marks: [{ type: 'bold' }] },
        {
          text: ' link',
          marks: [{ type: 'link', href: 'https://example.com' }],
        },
        { type: 'mention', name: 'Ada' },
      ],
    },
    {
      type: 'nodeLink',
      id: 'l1',
      link: { path: 'guides/install', name: 'Install', nodeType: 'page' },
    },
    {
      type: 'taskItem',
      id: 't1',
      attrs: { checked: true },
      children: [{ type: 'paragraph', id: 't1p', content: [{ text: 'Done' }] }],
    },
  ],
  fields: [],
  children: [],
  files: [],
  database: null,
  previous: null,
  next: { path: 'guides/install', name: 'Install', type: 'page' },
  ...overrides,
});

const json = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

// Answers the content API like the server does.
const serve = (
  routes: Record<string, (init?: RequestInit) => Response>
): ReturnType<typeof vi.fn> => {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.replace('https://api.test/public/wikis', '');
    const handler = routes[path];
    return handler ? handler(init) : json(404);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const open = (href: string) => {
  window.history.replaceState(null, '', href);
  return customRender(<WikiApp />);
};

beforeEach(() => {
  localStorage.clear();
  vi.stubEnv('VITE_WIKI_API_URL', 'https://api.test');
  window.scrollTo = vi.fn();
});

describe('wiki reader', () => {
  it('shows the navigation and the content received from the API', async () => {
    serve({
      '/docs': () => json(200, site),
      '/docs/page?path=': () => json(200, page()),
    });
    open('/wiki/docs');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Start' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Product Docs' })).toHaveAttribute(
      'href',
      '/wiki/docs'
    );
    // Navigation, with sections as titles.
    expect(screen.getByText('Guides')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Install' })[0]).toHaveAttribute(
      'href',
      '/wiki/docs/guides/install'
    );
    expect(
      screen.getByRole('heading', { level: 2, name: /One/ })
    ).toHaveAttribute('id', 'one');
    expect(screen.getByText('@Ada')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Suivant/ })).toHaveAttribute(
      'href',
      '/wiki/docs/guides/install'
    );
    expect(document.title).toBe('Start · Product Docs');
  });

  it('never turns content into markup', async () => {
    serve({
      '/docs': () => json(200, site),
      '/docs/page?path=': () => json(200, page()),
    });
    const { container } = open('/wiki/docs');

    await screen.findByText(/onerror=alert\(1\)/);
    expect(container.querySelector('img')).toBeNull();
    const link = screen.getByRole('link', { name: 'link' });
    expect(link).toHaveAttribute('href', 'https://example.com');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
  });

  it('changes page without reloading the app', async () => {
    const fetchMock = serve({
      '/docs': () => json(200, site),
      '/docs/page?path=': () => json(200, page()),
      '/docs/page?path=guides%2Finstall': () =>
        json(
          200,
          page({
            path: 'guides/install',
            title: 'Install',
            headings: [],
            blocks: [],
            next: null,
          })
        ),
    });
    open('/wiki/docs');
    await screen.findByRole('heading', { level: 1, name: 'Start' });

    await userEvent.click(screen.getAllByRole('link', { name: 'Install' })[0]!);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Install' })
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/wiki/docs/guides/install');
    // The wiki information is not loaded again.
    expect(
      fetchMock.mock.calls.filter(([url]) => url.endsWith('/public/wikis/docs'))
    ).toHaveLength(1);
  });

  it('follows a page that moved', async () => {
    serve({
      '/docs': () => json(200, site),
      '/docs/page?path=old': () => json(200, page({ path: 'guides/install' })),
    });
    open('/wiki/docs/old');

    await screen.findByRole('heading', { level: 1, name: 'Start' });
    await waitFor(() =>
      expect(window.location.pathname).toBe('/wiki/docs/guides/install')
    );
  });

  it('sends the access token kept for a wiki published by link', async () => {
    localStorage.setItem('colanode:wiki:token:docs', TOKEN);
    const fetchMock = serve({
      '/docs': (init) =>
        (init?.headers as Record<string, string>)['x-wiki-token'] === TOKEN
          ? json(200, { ...site, access: 'link' })
          : json(404),
      '/docs/page?path=': () => json(200, page()),
    });
    open('/wiki/docs');

    await screen.findByRole('heading', { level: 1, name: 'Start' });
    expect(fetchMock).toHaveBeenCalled();
  });

  it('says so when the wiki cannot be read', async () => {
    serve({});
    open('/wiki/docs');

    expect(await screen.findByText('Wiki introuvable')).toBeInTheDocument();
  });

  it('shows an unknown page inside the wiki', async () => {
    serve({ '/docs': () => json(200, site) });
    open('/wiki/docs/nope');

    expect(await screen.findByText('Page introuvable')).toBeInTheDocument();
    expect(
      screen.getByRole('navigation', { name: 'Navigation' })
    ).toBeInTheDocument();
  });
});

describe('wiki appearance', () => {
  const themed = (colors: Partial<WikiSiteOutput['colors']>) => ({
    ...site,
    colors: { accent: null, background: null, text: null, ...colors },
  });

  it('applies the colors of the wiki', async () => {
    serve({
      '/docs': () =>
        json(200, themed({ accent: '#ff5500', background: '#101820' })),
      '/docs/page?path=': () => json(200, page()),
    });
    const { container } = open('/wiki/docs');
    await screen.findByRole('heading', { level: 1, name: 'Start' });

    const root = container.querySelector('[style]') as HTMLElement;
    expect(root.style.getPropertyValue('--primary')).toBe('#ff5500');
    // Black reads better on this orange; white on the dark background.
    expect(root.style.getPropertyValue('--primary-foreground')).toBe('#000000');
    expect(root.style.getPropertyValue('--background')).toBe('#101820');
    expect(root.style.getPropertyValue('--foreground')).toBe('#ffffff');
    expect(document.body.style.backgroundColor).not.toBe('');
  });

  it('keeps the default theme without chosen colors', async () => {
    serve({
      '/docs': () => json(200, site),
      '/docs/page?path=': () => json(200, page()),
    });
    const { container } = open('/wiki/docs');
    await screen.findByRole('heading', { level: 1, name: 'Start' });

    expect(container.querySelector('[style*="--primary"]')).toBeNull();
    expect(container.querySelector('[style*="--background"]')).toBeNull();
  });

  it('opens the navigation from the menu on small screens', async () => {
    serve({
      '/docs': () => json(200, site),
      '/docs/page?path=': () => json(200, page()),
    });
    open('/wiki/docs');
    await screen.findByRole('heading', { level: 1, name: 'Start' });

    const button = screen.getByRole('button', { name: 'Ouvrir le menu' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    const before = screen.getAllByRole('navigation', { name: 'Navigation' });

    await userEvent.click(button);
    expect(screen.getByRole('button', { name: 'Fermer le menu' })).toBeTruthy();
    expect(
      screen.getAllByRole('navigation', { name: 'Navigation' }).length
    ).toBe(before.length + 1);
  });
});

describe('access links', () => {
  it('opens the wiki of an access link address', async () => {
    serve({
      '/access/resolve': () => json(200, { slug: 'docs' }),
      '/docs': () => json(200, site),
      '/docs/page?path=': () => json(200, page()),
    });
    open(`/wiki/_/s/${TOKEN}`);

    await screen.findByRole('heading', { level: 1, name: 'Start' });
    expect(window.location.pathname).toBe('/wiki/docs');
    expect(localStorage.getItem('colanode:wiki:token:docs')).toBe(TOKEN);
    // The secret does not stay in the history.
    expect(window.location.href).not.toContain(TOKEN);
  });

  it('tells when an access link was replaced', async () => {
    serve({});
    open(`/wiki/_/s/${TOKEN}`);
    expect(
      await screen.findByText(/Ce lien n'est pas valide/)
    ).toBeInTheDocument();
  });

  it('shows nothing to pick on the landing page', async () => {
    serve({});
    open('/wiki');
    expect(await screen.findByText('Wiki introuvable')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});
