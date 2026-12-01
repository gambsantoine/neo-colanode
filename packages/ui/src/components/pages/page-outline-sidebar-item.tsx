import { useNavigate } from '@tanstack/react-router';
import { ChevronRight, TableOfContents } from 'lucide-react';
import { useState } from 'react';

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@colanode/ui/components/ui/collapsible';
import {
  revealHeading,
  usePageOutline,
} from '@colanode/ui/hooks/use-page-outline';
import { cn } from '@colanode/ui/lib/utils';

interface PageOutlineSidebarItemProps {
  pageId: string;
  /** Whether the page is the one currently open. */
  isActive: boolean;
}

const LEVEL_INDENT = {
  1: 'pl-2',
  2: 'pl-5',
  3: 'pl-8',
} as const;

/** Table of contents of a page, shown as a child of the page in the sidebar. */
export const PageOutlineSidebarItem = ({
  pageId,
  isActive,
}: PageOutlineSidebarItemProps) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(true);
  const { headings, isPending } = usePageOutline(pageId);

  const openHeading = async (headingId: string) => {
    // Navigating to the page already open would reset its scroll position
    // (scroll restoration) and undo the scroll to the heading.
    if (!isActive) {
      await navigate({
        from: '/workspace/$userId',
        to: '$nodeId',
        params: { nodeId: pageId },
      });
    }
    revealHeading(headingId);
  };

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="group/outline w-full"
    >
      <CollapsibleTrigger asChild>
        <button
          type="button"
          className="text-sm flex h-7 w-full min-w-0 items-center gap-2 rounded-md px-2 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground cursor-pointer"
        >
          <TableOfContents className="size-4 shrink-0 group-hover/outline:hidden" />
          <ChevronRight className="hidden size-4 shrink-0 transition-transform group-hover/outline:block group-data-[state=open]/outline:rotate-90" />
          <span className="line-clamp-1 grow text-left">Table of contents</span>
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        {!isPending && headings.length === 0 ? (
          <p className="ml-3 px-2 py-1 text-xs text-muted-foreground">
            No headings
          </p>
        ) : (
          <ul className="ml-3 flex min-w-0 flex-col gap-0.5 py-0.5">
            {headings.map((heading) => (
              <li key={heading.id}>
                <button
                  type="button"
                  title={heading.text}
                  onClick={() => openHeading(heading.id)}
                  className={cn(
                    'flex h-7 w-full min-w-0 items-center rounded-md pr-2 text-left text-sm text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground cursor-pointer',
                    LEVEL_INDENT[heading.level],
                    heading.level === 1
                      ? 'font-medium'
                      : 'text-muted-foreground'
                  )}
                >
                  <span className="line-clamp-1">{heading.text}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
};
