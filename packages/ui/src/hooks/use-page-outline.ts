import { JSONContent } from '@tiptap/core';
import { useMemo } from 'react';

import { buildEditorContent } from '@colanode/client/lib';
import { EditorNodeTypes, RichTextContent } from '@colanode/core';
import { YDoc } from '@colanode/crdt';
import { useWorkspace } from '@colanode/ui/contexts/workspace';
import { useLiveQuery } from '@colanode/ui/hooks/use-live-query';

/** Workspace metadata: whether pages show their table of contents in the sidebar. */
export const PAGE_OUTLINE_METADATA_KEY = 'page.outline.visible';

export interface OutlineHeading {
  /** Block id, rendered as data-id on the heading element. */
  id: string;
  level: 1 | 2 | 3;
  text: string;
}

const HEADING_LEVELS: Record<string, OutlineHeading['level']> = {
  [EditorNodeTypes.Heading1]: 1,
  [EditorNodeTypes.Heading2]: 2,
  [EditorNodeTypes.Heading3]: 3,
};

const getText = (node: JSONContent): string =>
  node.text ?? (node.content ?? []).map(getText).join('');

const collectHeadings = (node: JSONContent, headings: OutlineHeading[]) => {
  const level = node.type ? HEADING_LEVELS[node.type] : undefined;
  if (level) {
    const id = node.attrs?.id;
    const text = getText(node).trim();
    if (typeof id === 'string' && text.length > 0) {
      headings.push({ id, level, text });
    }
    return;
  }

  for (const child of node.content ?? []) {
    collectHeadings(child, headings);
  }
};

/**
 * Headings of a page document, in order, read from the local document state
 * (merged state + pending updates), so it works for pages that are not open.
 */
export const usePageOutline = (pageId: string) => {
  const workspace = useWorkspace();

  const stateQuery = useLiveQuery({
    type: 'document.state.get',
    documentId: pageId,
    userId: workspace.userId,
  });

  const updatesQuery = useLiveQuery({
    type: 'document.updates.list',
    documentId: pageId,
    userId: workspace.userId,
  });

  const isPending = stateQuery.isPending || updatesQuery.isPending;

  const headings = useMemo(() => {
    if (isPending) {
      return [];
    }

    const ydoc = new YDoc(stateQuery.data?.state);
    for (const update of updatesQuery.data ?? []) {
      ydoc.applyUpdate(update.data);
    }

    const content = buildEditorContent(
      pageId,
      ydoc.getObject<RichTextContent>()
    );
    const result: OutlineHeading[] = [];
    collectHeadings(content, result);
    return result;
  }, [isPending, stateQuery.data, updatesQuery.data, pageId]);

  return { headings, isPending };
};

/**
 * Scrolls to a heading of the open page and puts the cursor at its end (or
 * just highlights it in a read-only page). The page may still be rendering
 * (e.g. right after navigating to it), so it retries for a short while.
 */
export const revealHeading = (headingId: string) => {
  const selector = `[data-id="${CSS.escape(headingId)}"]`;
  let attempts = 0;

  const tryReveal = () => {
    // Pick a visible element: hidden tabs may render the same page.
    const element = Array.from(
      document.querySelectorAll<HTMLElement>(selector)
    ).find((candidate) => candidate.getClientRects().length > 0);

    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
      focusHeading(element);
      return;
    }

    attempts += 1;
    if (attempts < 40) {
      setTimeout(tryReveal, 50);
    }
  };

  tryReveal();
};

const focusHeading = (element: HTMLElement) => {
  const editable = element.closest<HTMLElement>('[contenteditable="true"]');
  if (editable) {
    // ProseMirror follows the DOM selection: place the caret at the end of
    // the heading. preventScroll keeps the smooth scroll going.
    editable.focus({ preventScroll: true });
    const range = document.createRange();
    range.selectNodeContents(element);
    range.collapse(false);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  }

  // Brief highlight so the heading is easy to spot. A Web Animation leaves
  // the DOM untouched (ProseMirror would redraw on attribute changes).
  element.animate(
    [
      { backgroundColor: 'var(--accent)' },
      { backgroundColor: 'var(--accent)', offset: 0.6 },
      { backgroundColor: 'transparent' },
    ],
    { duration: 1500, easing: 'ease-out' }
  );
};
