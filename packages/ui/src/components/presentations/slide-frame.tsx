import { CSSProperties, ReactNode, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { cn } from '@colanode/ui/lib/utils';

// Slides are rendered in an iframe, so none of the app styles apply to them:
// a deck only gets the styles of its engine (Slidev or Reveal.js) and its own
// `<style>` tags. No utility framework is loaded: the deck brings its CSS.
// The content is still rendered by React, through a portal.

// Defense in depth: slides are sanitized, and the frame also refuses scripts,
// plugins, forms and a new base URL, whatever gets through.
const FRAME_CSP =
  "script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";

const FRAME_DOCUMENT = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${FRAME_CSP}"></head><body></body></html>`;

const BASE_CSS = `
html, body { margin: 0; height: 100%; overflow: hidden; background: transparent; }
body { font-family: ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
`;

interface SlideFrameProps {
  // Stylesheets of the engine, as text.
  styles: string[];
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  title?: string;
  onReady?: (document: Document) => void;
}

export const SlideFrame = ({
  styles,
  children,
  className,
  style,
  title = 'Slide',
  onReady,
}: SlideFrameProps) => {
  const [frame, setFrame] = useState<HTMLIFrameElement | null>(null);
  const [mount, setMount] = useState<HTMLElement | null>(null);
  const [styleElement, setStyleElement] = useState<HTMLStyleElement | null>(
    null
  );

  const setup = (element: HTMLIFrameElement) => {
    const doc = element.contentDocument;
    // The empty document an iframe starts with is replaced by the srcdoc one.
    if (!doc || doc.URL !== 'about:srcdoc' || doc.body.dataset.ready) {
      return;
    }

    doc.body.dataset.ready = 'true';

    const base = doc.createElement('style');
    base.textContent = BASE_CSS;
    doc.head.appendChild(base);

    // Engine styles: the defaults are in a low layer, the deck's win.
    const engine = doc.createElement('style');
    doc.head.appendChild(engine);
    setStyleElement(engine);

    const container = doc.createElement('div');
    container.style.height = '100%';
    doc.body.appendChild(container);

    // Shortcuts typed while the frame has the focus reach the app (players,
    // Reveal.js keyboard), as if the slide were part of the page.
    doc.addEventListener('keydown', (event) => {
      const forwarded = new KeyboardEvent('keydown', {
        key: event.key,
        code: event.code,
        shiftKey: event.shiftKey,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        metaKey: event.metaKey,
        repeat: event.repeat,
        bubbles: true,
        cancelable: true,
      });
      element.ownerDocument.dispatchEvent(forwarded);
      if (forwarded.defaultPrevented) {
        event.preventDefault();
      }
    });

    setMount(container);
    onReady?.(doc);
  };

  useEffect(() => {
    if (styleElement) {
      styleElement.textContent = styles.join('\n');
    }
  }, [styleElement, styles]);

  // Some browsers have the srcdoc document ready before `load`.
  useEffect(() => {
    if (frame?.contentDocument?.readyState === 'complete') {
      setup(frame);
    }
  }, [frame]);

  return (
    <>
      <iframe
        ref={setFrame}
        title={title}
        srcDoc={FRAME_DOCUMENT}
        // No scripts in the frame (the app drives it from outside); links
        // still open in a new tab.
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        onLoad={(event) => setup(event.currentTarget)}
        className={cn('block border-0 bg-transparent', className)}
        style={style}
      />
      {mount && createPortal(children, mount)}
    </>
  );
};
