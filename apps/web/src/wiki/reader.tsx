import { Menu, X } from 'lucide-react';
import { ReactNode, useEffect, useState } from 'react';

import type {
  WikiNavItem,
  WikiPageOutput,
  WikiSiteOutput,
} from '@colanode/core';
import {
  fetchWikiPage,
  fetchWikiSite,
  WikiApiError,
} from '@colanode/web/wiki/api';
import { BlockList, FileView } from '@colanode/web/wiki/content';
import { Link, navigate } from '@colanode/web/wiki/router';
import { readerHref } from '@colanode/web/wiki/routes';
import { wikiThemeStyle } from '@colanode/web/wiki/theme';

type State<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'missing' }
  | { status: 'error' };

// Loads data when `key` changes. 404 means unknown, unpublished, or in need
// of an access link: the reader does not tell them apart.
const useLoad = <T,>(key: string, load: () => Promise<T>): State<T> => {
  const [state, setState] = useState<{ key: string; value: State<T> }>({
    key,
    value: { status: 'loading' },
  });

  useEffect(() => {
    let cancelled = false;
    load()
      .then((data) => {
        if (!cancelled) {
          setState({ key, value: { status: 'ready', data } });
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setState({
            key,
            value: {
              status:
                error instanceof WikiApiError && error.status === 404
                  ? 'missing'
                  : 'error',
            },
          });
        }
      });

    return () => {
      cancelled = true;
    };
    // `load` only depends on `key`.
  }, [key]);

  return state.key === key ? state.value : { status: 'loading' };
};

const Message = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <div className="mx-auto max-w-xl px-4 py-24 text-center">
    <h1 className="text-2xl font-semibold">{title}</h1>
    <div className="mt-3 text-muted-foreground">{children}</div>
  </div>
);

const NavLink = ({
  slug,
  path,
  name,
  current,
  onNavigate,
}: {
  slug: string;
  path: string;
  name: string;
  current: boolean;
  onNavigate?: () => void;
}) => (
  <Link
    href={readerHref(slug, path)}
    onClick={onNavigate}
    aria-current={current ? 'page' : undefined}
    className={`block rounded-md border-l-2 px-3 py-1.5 text-sm transition-colors ${
      current
        ? 'border-primary bg-muted font-medium text-primary'
        : 'border-transparent text-foreground/80 hover:bg-muted hover:text-foreground'
    }`}
  >
    {name}
  </Link>
);

const NavList = ({
  slug,
  items,
  currentPath,
  onNavigate,
}: {
  slug: string;
  items: WikiNavItem[];
  currentPath: string;
  onNavigate?: () => void;
}) => (
  <ul className="space-y-0.5">
    {items.map((item) => {
      const current = item.path === currentPath;
      const open =
        current ||
        currentPath.startsWith(`${item.path}/`) ||
        item.type === 'category';
      return (
        <li key={item.path}>
          {item.type === 'category' ? (
            <div className="px-3 pt-4 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {item.name}
            </div>
          ) : (
            <NavLink
              slug={slug}
              path={item.path}
              name={item.name}
              current={current}
              onNavigate={onNavigate}
            />
          )}
          {open && item.children.length > 0 && (
            <div
              className={item.type === 'category' ? '' : 'ml-3 border-l pl-1'}
            >
              <NavList
                slug={slug}
                items={item.children}
                currentPath={currentPath}
                onNavigate={onNavigate}
              />
            </div>
          )}
        </li>
      );
    })}
  </ul>
);

const Navigation = ({
  slug,
  site,
  path,
  onNavigate,
}: {
  slug: string;
  site: WikiSiteOutput;
  path: string;
  onNavigate?: () => void;
}) => (
  <nav aria-label="Navigation">
    <NavLink
      slug={slug}
      path=""
      name="Accueil"
      current={path === ''}
      onNavigate={onNavigate}
    />
    <NavList
      slug={slug}
      items={site.nav}
      currentPath={path}
      onNavigate={onNavigate}
    />
  </nav>
);

const Breadcrumb = ({
  slug,
  nav,
  path,
}: {
  slug: string;
  nav: WikiNavItem[];
  path: string;
}) => {
  const trail: WikiNavItem[] = [];
  const find = (items: WikiNavItem[]): boolean =>
    items.some((item) => {
      trail.push(item);
      if (item.path === path || find(item.children)) {
        return true;
      }
      trail.pop();
      return false;
    });

  if (!path || !find(nav) || trail.length < 2) {
    return null;
  }

  return (
    <nav
      aria-label="Fil d'Ariane"
      className="mb-4 flex flex-wrap gap-1 text-sm text-muted-foreground"
    >
      <Link href={readerHref(slug)} className="hover:text-primary">
        Accueil
      </Link>
      {trail.slice(0, -1).map((item) => (
        <span key={item.path} className="flex gap-1">
          <span aria-hidden="true">/</span>
          <Link
            href={readerHref(slug, item.path)}
            className="hover:text-primary"
          >
            {item.name}
          </Link>
        </span>
      ))}
    </nav>
  );
};

const PageView = ({
  slug,
  site,
  page,
}: {
  slug: string;
  site: WikiSiteOutput;
  page: WikiPageOutput;
}) => {
  const toc = page.headings.filter((heading) => heading.level <= 4);
  const isEmpty =
    page.blocks.length === 0 &&
    page.children.length === 0 &&
    page.files.length === 0;

  return (
    <div className="flex gap-10">
      <article className="min-w-0 max-w-3xl flex-1">
        <Breadcrumb slug={slug} nav={site.nav} path={page.path} />
        <h1 className="mb-6 text-4xl font-bold tracking-tight">{page.title}</h1>
        <BlockList blocks={page.blocks} slug={slug} />
        {page.children.length > 0 && (
          <>
            {page.blocks.length > 0 && (
              <h2 className="mt-10 mb-3 text-2xl font-semibold">
                Dans cette section
              </h2>
            )}
            <ul className="grid gap-2 sm:grid-cols-2">
              {page.children.map((child) => (
                <li key={child.path}>
                  <Link
                    href={readerHref(slug, child.path)}
                    className="block rounded-lg border px-4 py-3 font-medium transition-colors hover:border-primary hover:text-primary"
                  >
                    {child.name}
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
        {page.files.length > 0 && (
          <>
            <h2 className="mt-10 mb-3 text-2xl font-semibold">Fichiers</h2>
            {page.files.map((file) => (
              <FileView key={file.id} slug={slug} file={file} />
            ))}
          </>
        )}
        {isEmpty && (
          <p className="text-muted-foreground">Cette page est vide.</p>
        )}
        {page.updatedAt && (
          <p className="mt-12 text-xs text-muted-foreground">
            Mis à jour le{' '}
            {new Date(page.updatedAt).toLocaleDateString('fr-FR', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </p>
        )}
        {(page.previous || page.next) && (
          <nav
            aria-label="Pages"
            className="mt-8 flex justify-between gap-4 border-t pt-6"
          >
            {page.previous ? (
              <Link
                href={readerHref(slug, page.previous.path)}
                className="rounded-lg border px-4 py-3 transition-colors hover:border-primary hover:text-primary"
              >
                <small className="block text-muted-foreground">Précédent</small>
                {page.previous.name}
              </Link>
            ) : (
              <span />
            )}
            {page.next && (
              <Link
                href={readerHref(slug, page.next.path)}
                className="rounded-lg border px-4 py-3 text-right transition-colors hover:border-primary hover:text-primary"
              >
                <small className="block text-muted-foreground">Suivant</small>
                {page.next.name}
              </Link>
            )}
          </nav>
        )}
      </article>
      {toc.length >= 2 && (
        <aside className="sticky top-24 hidden h-fit w-56 shrink-0 text-sm xl:block">
          <div className="mb-2 font-medium">Sur cette page</div>
          <ul className="space-y-1 border-l">
            {toc.map((heading) => (
              <li
                key={heading.id}
                style={{ paddingLeft: `${(heading.level - 1) * 0.5}rem` }}
              >
                <a
                  href={`#${heading.id}`}
                  className="text-muted-foreground hover:text-primary"
                >
                  {heading.text}
                </a>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </div>
  );
};

const Page = ({
  slug,
  site,
  path,
}: {
  slug: string;
  site: WikiSiteOutput;
  path: string;
}) => {
  const state = useLoad<WikiPageOutput>(`${slug}:${path}`, () =>
    fetchWikiPage(slug, path)
  );

  useEffect(() => {
    if (state.status === 'ready') {
      document.title = `${state.data.title} · ${site.title}`;
      // A renamed page keeps working: the address follows its new path.
      if (state.data.path !== path) {
        navigate(readerHref(slug, state.data.path), { replace: true });
      }
    }
  }, [state, site.title, slug, path]);

  if (state.status === 'loading') {
    return <div className="h-64 animate-pulse rounded-md bg-muted" />;
  }

  if (state.status === 'ready') {
    return <PageView slug={slug} site={site} page={state.data} />;
  }

  return (
    <Message
      title={
        state.status === 'missing' ? 'Page introuvable' : 'Erreur de chargement'
      }
    >
      {state.status === 'missing'
        ? "Cette page n'existe pas ou n'est plus publiée."
        : 'Le contenu est momentanément indisponible.'}
    </Message>
  );
};

// Colors of the page also reach the area behind it (overscroll, margins).
const useBodyBackground = (color: string | null) => {
  useEffect(() => {
    if (!color) {
      return;
    }

    const previous = document.body.style.backgroundColor;
    document.body.style.backgroundColor = color;
    return () => {
      document.body.style.backgroundColor = previous;
    };
  }, [color]);
};

export const WikiReader = ({ slug, path }: { slug: string; path: string }) => {
  const site = useLoad<WikiSiteOutput>(slug, () => fetchWikiSite(slug));
  const [menuOpen, setMenuOpen] = useState(false);

  const data = site.status === 'ready' ? site.data : null;
  useBodyBackground(data?.colors.background ?? null);

  useEffect(() => {
    document.title = data ? data.title : 'Wiki';
  }, [data]);

  // The menu closes when the reader goes to another page.
  useEffect(() => setMenuOpen(false), [path]);

  if (site.status === 'loading') {
    return (
      <div className="mx-auto mt-24 h-24 max-w-xl animate-pulse rounded-md bg-muted" />
    );
  }

  if (!data) {
    return site.status === 'missing' ? (
      <Message title="Wiki introuvable">
        Ce wiki n'existe pas, n'est plus publié, ou demande un lien d'accès.
      </Message>
    ) : (
      <Message title="Erreur de chargement">
        Le serveur est momentanément indisponible.
      </Message>
    );
  }

  return (
    <div
      className="min-h-screen bg-background text-foreground"
      style={wikiThemeStyle(data.colors)}
    >
      <header className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
          <button
            type="button"
            aria-label={menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
            className="-ml-1 rounded-md p-1.5 hover:bg-muted md:hidden"
          >
            {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
          <Link
            href={readerHref(slug)}
            className="truncate text-lg font-semibold hover:text-primary"
          >
            {data.title}
          </Link>
        </div>
        {menuOpen && (
          <div className="max-h-[70vh] overflow-y-auto border-t px-4 py-3 md:hidden">
            <Navigation
              slug={slug}
              site={data}
              path={path}
              onNavigate={() => setMenuOpen(false)}
            />
          </div>
        )}
      </header>
      <div className="mx-auto flex max-w-7xl gap-10 px-4 py-8">
        <aside className="sticky top-24 hidden h-fit max-h-[calc(100vh-8rem)] w-60 shrink-0 overflow-y-auto md:block">
          <Navigation slug={slug} site={data} path={path} />
        </aside>
        <main className="min-w-0 flex-1">
          <Page slug={slug} site={data} path={path} />
        </main>
      </div>
    </div>
  );
};
