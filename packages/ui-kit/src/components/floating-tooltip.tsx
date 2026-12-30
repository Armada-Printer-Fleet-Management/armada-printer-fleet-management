import * as React from 'react';

import { cn } from '../lib/utils';
import { TOOLTIP_BUBBLE } from './tooltip';

const GAP_PX = 8;

/** The element a floating tooltip describes: the one hovered, or else the one focused. */
export function useTooltipAnchor() {
  const [hovered, setHovered] = React.useState<HTMLElement | null>(null);
  const [focused, setFocused] = React.useState<HTMLElement | null>(null);

  /** Spread on every element the tooltip can describe. */
  const anchorProps = {
    onPointerEnter: (event: React.PointerEvent<HTMLElement>) =>
      setHovered(event.currentTarget),
    onPointerLeave: () => setHovered(null),
    onFocus: (event: React.FocusEvent<HTMLElement>) => {
      // Not the focus a click leaves, which would hold the tooltip open.
      if (event.currentTarget.matches(':focus-visible'))
        setFocused(event.currentTarget);
    },
    onBlur: () => setFocused(null),
  };
  return { anchor: hovered ?? focused, anchorProps };
}

export interface FloatingTooltipProps {
  anchor: HTMLElement;
  children: React.ReactNode;
}

/**
 * A tooltip for something inside a box that scrolls, which would cut off a Tooltip's bubble. It
 * is placed against the window: under its anchor, or above when there is no room below.
 */
export function FloatingTooltip({ anchor, children }: FloatingTooltipProps) {
  const ref = React.useRef<HTMLSpanElement>(null);

  React.useLayoutEffect(() => {
    const place = () => {
      const bubble = ref.current;
      if (!bubble) return;
      const target = anchor.getBoundingClientRect();
      const centred = target.left + (target.width - bubble.offsetWidth) / 2;
      const furthest = window.innerWidth - bubble.offsetWidth - GAP_PX;
      const below = target.bottom + GAP_PX;
      const fitsBelow = below + bubble.offsetHeight <= window.innerHeight;
      bubble.style.left = `${Math.max(GAP_PX, Math.min(centred, furthest))}px`;
      bubble.style.top = `${fitsBelow ? below : target.top - GAP_PX - bubble.offsetHeight}px`;
    };
    place();
    // Captured, because a box's scroll events do not reach the window.
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [anchor, children]);

  return (
    <span
      ref={ref}
      role="tooltip"
      className={cn(
        TOOLTIP_BUBBLE,
        'fixed w-max max-w-[calc(100vw-1rem)] wrap-anywhere whitespace-normal',
      )}
    >
      {children}
    </span>
  );
}
