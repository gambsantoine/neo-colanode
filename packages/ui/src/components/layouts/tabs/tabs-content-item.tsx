import { RouterProvider } from '@tanstack/react-router';
import { useRef } from 'react';

import { AppErrorBoundary } from '@colanode/ui/components/app/app-error';
import { useTabManager } from '@colanode/ui/contexts/tab-manager';
import { cn } from '@colanode/ui/lib/utils';

interface TabsContentItemProps {
  id: string;
  isActive: boolean;
}

export const TabsContentItem = ({ id, isActive }: TabsContentItemProps) => {
  const tabManager = useTabManager();
  const routerRef = useRef(tabManager.getRouter(id));

  return (
    <div
      data-tab-content
      className={cn(
        'absolute inset-0 transition-opacity duration-200',
        isActive ? 'opacity-100 z-10' : 'opacity-0 z-0'
      )}
      style={{
        pointerEvents: isActive ? 'auto' : 'none',
      }}
    >
      <AppErrorBoundary>
        <RouterProvider router={routerRef.current} />
      </AppErrorBoundary>
    </div>
  );
};
