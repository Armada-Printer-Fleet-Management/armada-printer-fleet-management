import * as React from 'react';

import { XIcon } from '../icons/x-icon';
import { cn } from '../lib/utils';
import { BadgeTone } from './badge';

const toneClasses: Record<BadgeTone, string> = {
  [BadgeTone.SUCCESS]: 'border-success bg-success-tint text-success',
  [BadgeTone.WARNING]: 'border-warning bg-warning-tint text-warning',
  [BadgeTone.ERROR]: 'border-error bg-error-tint text-error',
  [BadgeTone.INFO]: 'border-info bg-info-tint text-info',
  [BadgeTone.NEUTRAL]: 'border-border bg-card text-card-foreground',
};

// Few enough to take in at a glance; an older one makes way for a newer one.
const MAX_TOASTS = 3;

export interface ToastOptions {
  /** The same tones as Badge: success, info, error and so on. Neutral unless set. */
  tone?: BadgeTone;
}

interface ToastItem {
  id: number;
  message: string;
  tone: BadgeTone;
}

interface ToastContextValue {
  /** Shows a short message in the bottom-right corner, which goes away by itself. */
  toast: (message: string, options?: ToastOptions) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

export interface ToastProviderProps {
  /** How long each message stays, in milliseconds. Infinity keeps them until dismissed. */
  duration?: number;
  children?: React.ReactNode;
}

/**
 * Shows the messages useToast() sends, stacked in the bottom-right corner. Each stays while the
 * pointer or keyboard focus is on it, and has a button to dismiss it early.
 */
function ToastProvider({ duration = 5000, children }: ToastProviderProps) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);
  const nextId = React.useRef(0);

  const toast = React.useCallback(
    (message: string, { tone = BadgeTone.NEUTRAL }: ToastOptions = {}) => {
      const id = nextId.current++;
      setToasts((current) =>
        [...current, { id, message, tone }].slice(-MAX_TOASTS),
      );
    },
    [],
  );

  const dismiss = React.useCallback((id: number) => {
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  const context = React.useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={context}>
      {children}
      <section aria-label="Notifications">
        <div
          // Present from the start, so a screen reader announces each message as it arrives.
          aria-live="polite"
          className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
        >
          {toasts.map((item) => (
            <ToastMessage
              key={item.id}
              item={item}
              duration={duration}
              onDismiss={dismiss}
            />
          ))}
        </div>
      </section>
    </ToastContext.Provider>
  );
}

function ToastMessage({
  item,
  duration,
  onDismiss,
}: {
  item: ToastItem;
  duration: number;
  onDismiss: (id: number) => void;
}) {
  const [paused, setPaused] = React.useState(false);

  React.useEffect(() => {
    // setTimeout would treat Infinity as no delay at all.
    if (paused || !Number.isFinite(duration)) return;
    const timer = setTimeout(() => onDismiss(item.id), duration);
    return () => clearTimeout(timer);
  }, [paused, duration, item.id, onDismiss]);

  return (
    <div
      role={item.tone === BadgeTone.ERROR ? 'alert' : 'status'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={cn(
        'pointer-events-auto flex items-start gap-2 rounded-lg border px-3 py-2 text-sm shadow-lg',
        toneClasses[item.tone],
      )}
    >
      <p className="flex-1">{item.message}</p>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => onDismiss(item.id)}
        className="-mr-1 cursor-pointer rounded-md p-0.5 hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <XIcon className="size-4" />
      </button>
    </div>
  );
}

/** Sends a message to the nearest ToastProvider. */
function useToast(): ToastContextValue {
  const context = React.useContext(ToastContext);
  if (!context) throw new Error('useToast must be used within a ToastProvider');
  return context;
}

export { ToastProvider, useToast };
