import { eq, inArray, useLiveQuery } from '@tanstack/react-db';
import { useRouterState } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';

import { LocalNode, LocalPageNode } from '@colanode/client/types';
import { NodeRole } from '@colanode/core';
import { Avatar } from '@colanode/ui/components/avatars/avatar';
import { SidebarItem } from '@colanode/ui/components/layouts/sidebars/sidebar-item';
import { PageOutlineSidebarItem } from '@colanode/ui/components/pages/page-outline-sidebar-item';
import { PageSettings } from '@colanode/ui/components/pages/page-settings';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@colanode/ui/components/ui/collapsible';
import { Link } from '@colanode/ui/components/ui/link';
import { useWorkspace } from '@colanode/ui/contexts/workspace';
import { useMetadata } from '@colanode/ui/hooks/use-metadata';
import { PAGE_OUTLINE_METADATA_KEY } from '@colanode/ui/hooks/use-page-outline';
import { cn } from '@colanode/ui/lib/utils';

interface PageSidebarItemProps {
  page: LocalPageNode;
  role: NodeRole | null;
}

export const PageSidebarItem = ({ page, role }: PageSidebarItemProps) => {
  const workspace = useWorkspace();
  const [open, setOpen] = useState(false);
  const [outlineVisible] = useMetadata<boolean>(
    workspace.userId,
    PAGE_OUTLINE_METADATA_KEY
  );
  const showOutline = outlineVisible === true;
  // The sidebar is rendered outside the route tree: read the open node from
  // the router state (useParams would throw here).
  const isActivePage = useRouterState({
    select: (state) =>
      state.matches.some(
        (match) => (match.params as { nodeId?: string }).nodeId === page.id
      ),
  });

  // Reveal the table of contents of the open page when it is turned on.
  useEffect(() => {
    if (showOutline && isActivePage) {
      setOpen(true);
    }
  }, [showOutline, isActivePage]);

  const childrenQuery = useLiveQuery(
    (q) =>
      q
        .from({ nodes: workspace.collections.nodes })
        .where(({ nodes }) => eq(nodes.parentId, page.id))
        .where(({ nodes }) =>
          inArray(nodes.type, ['page', 'presentation', 'database', 'folder'])
        )
        .orderBy(({ nodes }) => nodes.id, 'asc'),
    [workspace.userId, page.id]
  );

  const children = (childrenQuery.data ?? []) as LocalNode[];
  const hasChildren = children.length > 0 || showOutline;

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="group/page-item w-full"
    >
      <Link from="/workspace/$userId" to="$nodeId" params={{ nodeId: page.id }}>
        {({ isActive }) => (
          <div
            className={cn(
              'group/page-row text-sm flex h-7 min-w-0 items-center gap-2 rounded-md px-2 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground cursor-pointer',
              isActive &&
                'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
            )}
          >
            {hasChildren ? (
              <CollapsibleTrigger asChild>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setOpen(!open);
                  }}
                  className="flex items-center cursor-pointer rounded-sm hover:bg-sidebar-border"
                >
                  <Avatar
                    id={page.id}
                    avatar={page.avatar}
                    name={page.name}
                    className="group-hover/page-row:hidden size-4 shrink-0"
                  />
                  <ChevronRight className="hidden transition-transform group-hover/page-row:block group-data-[state=open]/page-item:rotate-90 size-4 shrink-0" />
                </button>
              </CollapsibleTrigger>
            ) : (
              <Avatar
                id={page.id}
                avatar={page.avatar}
                name={page.name}
                className="size-4 shrink-0"
              />
            )}
            <span className="line-clamp-1 w-full grow text-left">
              {page.name ?? 'Unnamed'}
            </span>
            {role && (
              <div
                className="opacity-0 group-hover/page-row:opacity-100 shrink-0"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
              >
                <PageSettings page={page} role={role} />
              </div>
            )}
          </div>
        )}
      </Link>
      {hasChildren && (
        <CollapsibleContent>
          <ul className="ml-3 flex min-w-0 flex-col gap-0.5 py-0.5">
            {showOutline && (
              <li>
                <PageOutlineSidebarItem
                  pageId={page.id}
                  isActive={isActivePage}
                />
              </li>
            )}
            {children.map((child) => (
              <li key={child.id}>
                <SidebarItem node={child} role={role} />
              </li>
            ))}
          </ul>
        </CollapsibleContent>
      )}
    </Collapsible>
  );
};
