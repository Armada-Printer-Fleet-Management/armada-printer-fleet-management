import { cn } from '@armada/ui-kit';
import { Outlet } from 'react-router';

import { DesktopNavRail } from './DesktopNavRail';
import { SignInPrompt } from './SignInPrompt';

export interface DesktopAppLayoutProps {
  /** Off for a workspace page, such as the slicer: no padding, and the rail starts collapsed. */
  padded?: boolean;
}

export function DesktopAppLayout({ padded = true }: DesktopAppLayoutProps) {
  return (
    <div className="flex h-screen bg-background text-foreground">
      <DesktopNavRail defaultExpanded={padded} />
      <main
        className={cn(
          'relative min-w-0 flex-1',
          padded ? 'overflow-y-auto p-8' : 'overflow-hidden',
        )}
      >
        <Outlet />
      </main>
      <SignInPrompt />
    </div>
  );
}
