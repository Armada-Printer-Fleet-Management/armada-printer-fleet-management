import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@armada/ui-kit';
import { type ReactNode, useEffect, useState } from 'react';

// Long enough to read, so a fast fetch does not flash the dialog and look like a glitch.
const MIN_VISIBLE_MS = 1500;

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * On a first launch, while the brand is fetched for the first time, says the theme is being set
 * up instead of showing the default theme and then switching. Renders its children once `setup`
 * settles, whether it succeeded or not; without `setup` it renders them at once.
 */
export function BrandSetupGate({
  setup,
  children,
}: {
  setup: Promise<unknown> | null;
  children: ReactNode;
}) {
  const [ready, setReady] = useState(setup === null);

  useEffect(() => {
    if (setup === null) return;
    let mounted = true;
    void Promise.allSettled([setup, wait(MIN_VISIBLE_MS)]).then(() => {
      if (mounted) setReady(true);
    });
    return () => {
      mounted = false;
    };
  }, [setup]);

  if (ready) return children;
  return (
    <Dialog
      open
      aria-busy="true"
      className="w-[min(24rem,calc(100vw-2rem))] items-center text-center backdrop:backdrop-blur-sm"
    >
      <span
        aria-hidden="true"
        className="size-8 rounded-full border-4 border-border border-t-primary motion-safe:animate-spin"
      />
      <DialogHeader className="items-center">
        <DialogTitle>Configuring site themes</DialogTitle>
        <DialogDescription>
          Loading your organization&apos;s colours and logo. This only happens
          the first time the app opens.
        </DialogDescription>
      </DialogHeader>
    </Dialog>
  );
}
