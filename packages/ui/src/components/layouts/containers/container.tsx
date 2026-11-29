import { Fullscreen } from 'lucide-react';
import { useRef, useState } from 'react';

import { SidebarMobile } from '@colanode/ui/components/layouts/sidebars/sidebar-mobile';
import {
  ScrollArea,
  ScrollBar,
  ScrollViewport,
} from '@colanode/ui/components/ui/scroll-area';
import { useApp } from '@colanode/ui/contexts/app';
import {
  ContainerContext,
  ContainerType,
} from '@colanode/ui/contexts/container';
import { useIsMobile } from '@colanode/ui/hooks/use-is-mobile';
import { cn } from '@colanode/ui/lib/utils';

interface ContainerProps {
  type: ContainerType;
  children: React.ReactNode;
  breadcrumb?: React.ReactNode;
  actions?: React.ReactNode;
  onFullscreen?: () => void;
  // Content fills the page edge to edge (no side padding), e.g. tools.
  flush?: boolean;
  // Removes the band above the content (breadcrumb and actions). Kept on
  // mobile, where it holds the sidebar button.
  hideHeader?: boolean;
  // The content takes the whole height and manages its own scrolling.
  fill?: boolean;
}

export const Container = ({
  type,
  children,
  breadcrumb,
  actions,
  onFullscreen,
  flush = false,
  hideHeader = false,
  fill = false,
}: ContainerProps) => {
  const app = useApp();
  const isMobile = useIsMobile();

  const scrollAreaRef = useRef<HTMLDivElement>(null!);
  const scrollViewportRef = useRef<HTMLDivElement>(null!);
  const [actionsSlot, setActionsSlot] = useState<HTMLDivElement | null>(null);

  return (
    <ContainerContext.Provider
      value={{
        type,
        scrollAreaRef,
        scrollViewportRef,
        actionsSlot,
      }}
    >
      <div className="flex h-full flex-col">
        {(!hideHeader || isMobile) && (
          <div
            className={cn(
              'sticky top-0 z-20 flex flex-row w-full items-center gap-2 p-3 h-10 shrink-0 bg-background/80 backdrop-blur',
              !flush && 'mb-2',
              app.type === 'mobile' && 'p-0 pr-2'
            )}
          >
            {isMobile && type === 'full' && <SidebarMobile />}
            {type === 'modal' && onFullscreen && (
              <Fullscreen
                className="size-4 cursor-pointer text-muted-foreground hover:text-foreground"
                onClick={onFullscreen}
              />
            )}
            <div className="flex-1 flex justify-between items-center">
              <div>{type === 'full' ? breadcrumb : null}</div>
              <div className="flex items-center gap-3">
                <div ref={setActionsSlot} className="flex items-center gap-3" />
                {actions}
              </div>
            </div>
          </div>
        )}
        {fill ? (
          <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
        ) : (
          <ScrollArea ref={scrollAreaRef} className="overflow-hidden h-full">
            <ScrollViewport ref={scrollViewportRef} className="h-full">
              <div
                className={cn(
                  'min-h-0 flex-1 h-full',
                  !flush && 'lg:px-10 px-4'
                )}
              >
                {children}
              </div>
            </ScrollViewport>
            <ScrollBar orientation="horizontal" />
            <ScrollBar orientation="vertical" />
          </ScrollArea>
        )}
      </div>
    </ContainerContext.Provider>
  );
};
