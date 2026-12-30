import * as React from 'react';

// Long enough that most loads finish first, and short enough that a slow one still feels noticed.
const SLOW_LOAD_MS = 200;

/**
 * Whether a load has gone on long enough to show that it is loading. Showing that for a quick one
 * would only flicker. `since` is when the load began, from Date.now(). Changing it starts again.
 */
export function useSlowLoad(since: number): boolean {
  const [passed, setPassed] = React.useState<number>();

  // Before painting, so a load that is already slow shows it at once.
  React.useLayoutEffect(() => {
    const left = since + SLOW_LOAD_MS - Date.now();
    if (left <= 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- must land before the paint
      setPassed(since);
      return;
    }
    const timer = setTimeout(() => setPassed(since), left);
    return () => clearTimeout(timer);
  }, [since]);

  return passed === since;
}
