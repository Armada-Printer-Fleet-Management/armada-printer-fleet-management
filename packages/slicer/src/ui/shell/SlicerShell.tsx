import { cn } from '@armada/ui-kit';
import type * as React from 'react';

const PANEL_MOTION =
  'transition-[width] duration-300 ease-out motion-reduce:transition-none';

export interface SlicerShellProps {
  /** The page's own header: back link, file, printer and the page's actions. */
  header: React.ReactNode;
  /** The 3D or layer view. Fills the space between the side panels. */
  children: React.ReactNode;
  left?: React.ReactNode;
  right?: React.ReactNode;
  /** Slides the left panel shut, keeping its content mounted so it slides open again. */
  leftCollapsed?: boolean;
  /** Widens the right panel to half the page, for content that needs the room. */
  rightExpanded?: boolean;
  /** The decision or submit bar along the bottom. */
  footer?: React.ReactNode;
  /**
   * Whether the view is the page's main landmark. Turn it off inside a layout that already has a
   * `<main>`: a page may have only one.
   */
  mainLandmark?: boolean;
  className?: string;
}

/**
 * The slicer's page frame, shared by both apps: a header, the view between optional side panels,
 * and an optional bar along the bottom. Each app fills it with the panels its slicer modes use.
 */
export function SlicerShell({
  header,
  children,
  left,
  right,
  leftCollapsed = false,
  rightExpanded = false,
  footer,
  mainLandmark = true,
  className,
}: SlicerShellProps) {
  const View = mainLandmark ? 'main' : 'div';
  return (
    <div
      className={cn('flex h-full min-h-0 flex-col bg-background', className)}
    >
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-card px-4">
        {header}
      </header>
      <div className="flex min-h-0 flex-1">
        {left && (
          <aside
            inert={leftCollapsed}
            className={cn(
              PANEL_MOTION,
              'shrink-0 overflow-x-hidden overflow-y-auto border-border bg-card',
              leftCollapsed ? 'w-0' : 'w-[300px] border-r',
            )}
          >
            {/* A fixed width, so the content slides rather than reflowing as the panel shuts. */}
            <div className="w-[300px]">{left}</div>
          </aside>
        )}
        <View className="relative min-w-0 flex-1">{children}</View>
        {right && (
          <aside
            className={cn(
              PANEL_MOTION,
              'shrink-0 overflow-y-auto border-l border-border bg-card',
              rightExpanded ? 'w-1/2' : 'w-[320px]',
            )}
          >
            {right}
          </aside>
        )}
      </div>
      {footer && (
        <footer className="flex h-[72px] shrink-0 items-center gap-3 border-t border-border bg-card px-4">
          {footer}
        </footer>
      )}
    </div>
  );
}
