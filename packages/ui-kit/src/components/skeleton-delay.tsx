import * as React from 'react';

import { useSlowLoad } from '../lib/use-slow-load';

export interface SkeletonDelayProps extends React.HTMLAttributes<HTMLDivElement> {
  /** When the load began, from Date.now(). Left out, when this first appeared. */
  since?: number;
}

/** Holds a skeleton's room, but hides it until the load is slow enough to be worth showing. */
export function SkeletonDelay({ since, style, ...props }: SkeletonDelayProps) {
  const [appeared] = React.useState(() => Date.now());
  const slow = useSlowLoad(since ?? appeared);
  return (
    <div
      style={{ ...style, visibility: slow ? undefined : 'hidden' }}
      {...props}
    />
  );
}
