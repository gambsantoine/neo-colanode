import type {
  WikiAccessResolveOutput,
  WikiPageOutput,
  WikiSiteOutput,
} from '@colanode/core';

// The reader only consumes the content API of the Colanode server: pages
// come back as data and are displayed here.

const TOKEN_HEADER = 'x-wiki-token';
const tokenKey = (slug: string) => `colanode:wiki:token:${slug}`;

export class WikiApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
  }
}

export const getWikiToken = (slug: string): string | null => {
  try {
    return localStorage.getItem(tokenKey(slug));
  } catch {
    return null;
  }
};

export const saveWikiToken = (slug: string, token: string) => {
  try {
    localStorage.setItem(tokenKey(slug), token);
  } catch {
    // The reader then asks for the link again on each visit.
  }
};

export const forgetWikiToken = (slug: string) => {
  try {
    localStorage.removeItem(tokenKey(slug));
  } catch {
    // ignore
  }
};

// Extracts the secret of a pasted access link (or the secret itself).
export const parseAccessInput = (input: string): string | null => {
  const value = input.trim();
  const match = /(cwl_[A-Za-z0-9]+)/.exec(value);
  return match ? match[1]! : null;
};

let apiBase: Promise<string> | null = null;

// Address of the Colanode server: build setting, then the first server
// listed by the deployment (servers.json), then the page origin.
export const resolveApiBase = (): Promise<string> => {
  if (!apiBase) {
    apiBase = (async () => {
      const configured = import.meta.env.VITE_WIKI_API_URL as
        string | undefined;
      if (configured) {
        return configured.replace(/\/+$/, '');
      }

      try {
        const response = await fetch('/servers.json');
        const body = (await response.json()) as { servers?: string[] };
        const first = body.servers?.[0];
        if (first) {
          return first.replace(/\/config\/?$/, '').replace(/\/+$/, '');
        }
      } catch {
        // Falls back to the page origin.
      }

      return window.location.origin;
    })();
  }

  return apiBase;
};

const request = async (
  path: string,
  options: { slug?: string; method?: string; body?: unknown } = {}
): Promise<Response> => {
  const base = await resolveApiBase();
  const headers: Record<string, string> = {};
  const token = options.slug ? getWikiToken(options.slug) : null;
  if (token) {
    headers[TOKEN_HEADER] = token;
  }
  if (options.body !== undefined) {
    headers['content-type'] = 'application/json';
  }

  const response = await fetch(`${base}/public/wikis${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  if (!response.ok) {
    throw new WikiApiError(response.status, `HTTP ${response.status}`);
  }

  return response;
};

const getJson = async <T>(path: string, slug: string): Promise<T> =>
  (await request(path, { slug })).json() as Promise<T>;

export const fetchWikiSite = (slug: string) =>
  getJson<WikiSiteOutput>(`/${slug}`, slug);

export const fetchWikiPage = (slug: string, path: string) =>
  getJson<WikiPageOutput>(
    `/${slug}/page?path=${encodeURIComponent(path)}`,
    slug
  );

export const resolveAccessToken = async (
  token: string
): Promise<WikiAccessResolveOutput> =>
  (
    await request('/access/resolve', { method: 'POST', body: { token } })
  ).json() as Promise<WikiAccessResolveOutput>;

// Files are fetched with the access header, then shown from memory: an
// <img> or a link cannot send it.
export const fetchWikiFile = async (
  slug: string,
  file: { id: string; name: string }
): Promise<Blob> =>
  (
    await request(
      `/${slug}/files/${file.id}/${encodeURIComponent(file.name)}`,
      {
        slug,
      }
    )
  ).blob();
