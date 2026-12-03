import { AnchorHTMLAttributes, MouseEvent, useSyncExternalStore } from 'react';

const NAVIGATE_EVENT = 'colanode:wiki:navigate';

const subscribe = (callback: () => void) => {
  window.addEventListener('popstate', callback);
  window.addEventListener(NAVIGATE_EVENT, callback);
  return () => {
    window.removeEventListener('popstate', callback);
    window.removeEventListener(NAVIGATE_EVENT, callback);
  };
};

const snapshot = () => window.location.pathname + window.location.search;

// Pathname and query string of the page, updated on every navigation.
export const useLocation = (): { pathname: string; search: string } => {
  const value = useSyncExternalStore(subscribe, snapshot);
  const index = value.indexOf('?');
  return index === -1
    ? { pathname: value, search: '' }
    : { pathname: value.slice(0, index), search: value.slice(index) };
};

export const navigate = (href: string, options: { replace?: boolean } = {}) => {
  if (options.replace) {
    window.history.replaceState(null, '', href);
  } else {
    window.history.pushState(null, '', href);
  }

  window.dispatchEvent(new Event(NAVIGATE_EVENT));
  window.scrollTo(0, 0);
};

export const Link = ({
  href,
  onClick,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
  <a
    href={href}
    onClick={(event: MouseEvent<HTMLAnchorElement>) => {
      onClick?.(event);
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      event.preventDefault();
      navigate(href);
    }}
    {...props}
  />
);
