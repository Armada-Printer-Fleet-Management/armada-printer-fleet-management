import {
  ChevronRightIcon,
  ClipboardCheckIcon,
  cn,
  type IconProps,
  LayersIcon,
  ModelIcon,
} from '@armada/ui-kit';
import * as React from 'react';

import { SLICER_STAGES, type SlicerStage } from './pipeline';
import { UNAVAILABLE_CLASS, UnavailableReason } from './UnavailableReason';

const STAGE_LABELS: Record<SlicerStage, string> = {
  model: 'Model',
  layers: 'Layers',
  review: 'Review',
};

const STAGE_ICONS: Record<SlicerStage, React.ComponentType<IconProps>> = {
  model: ModelIcon,
  layers: LayersIcon,
  review: ClipboardCheckIcon,
};

const STEP_CLASS =
  'relative flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 text-sm text-foreground hover:bg-secondary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-[current=step]:font-semibold aria-[current=step]:hover:bg-transparent aria-disabled:opacity-50 aria-disabled:hover:bg-transparent';

interface Box {
  left: number;
  width: number;
}

export interface StageIndicatorProps {
  stage: SlicerStage;
  /** Why each stage cannot be opened now; unset for one that can. */
  unavailable: Record<SlicerStage, string | undefined>;
  onStageChange: (stage: SlicerStage) => void;
  className?: string;
}

/**
 * The pipeline's stages, Model › Layers › Review, with the current one marked by a highlight that
 * slides to it. A stage with something to show opens on click; one without is muted and says why.
 */
export function StageIndicator({
  stage,
  unavailable,
  onStageChange,
  className,
}: StageIndicatorProps) {
  const frame = React.useRef<HTMLDivElement>(null);
  const steps = React.useRef(new Map<SlicerStage, HTMLButtonElement>());
  const [highlight, setHighlight] = React.useState<Box & { slide: boolean }>();
  const shownStage = React.useRef<SlicerStage>(undefined);

  React.useLayoutEffect(() => {
    // Only a change of stage slides; the first placement and a resize jump straight there.
    const place = (slide: boolean) => {
      const step = steps.current.get(stage);
      const box = frame.current?.getBoundingClientRect();
      if (!step || !box) return;
      const rect = step.getBoundingClientRect();
      setHighlight({ left: rect.left - box.left, width: rect.width, slide });
    };
    place(shownStage.current !== undefined && shownStage.current !== stage);
    shownStage.current = stage;
    if (!frame.current) return;
    // The observer reports once on observing, which the placement above already covers.
    let observed = false;
    const resize = new ResizeObserver(() => {
      if (observed) place(false);
      observed = true;
    });
    resize.observe(frame.current);
    return () => resize.disconnect();
  }, [stage]);

  return (
    <div ref={frame} className={cn('relative', className)}>
      {highlight && (
        <span
          aria-hidden="true"
          className={cn(
            'absolute top-0 h-8 rounded-md bg-secondary',
            highlight.slide &&
              'transition-[left,width] duration-300 ease-out motion-reduce:transition-none',
          )}
          style={{ left: highlight.left, width: highlight.width }}
        />
      )}
      <ol aria-label="Steps" className="flex items-center gap-1">
        {SLICER_STAGES.map((item, index) => {
          const Icon = STAGE_ICONS[item];
          const reason = item === stage ? undefined : unavailable[item];
          return (
            <li key={item} className="flex items-center gap-1">
              {index > 0 && (
                <ChevronRightIcon className="size-4 text-muted-foreground" />
              )}
              <UnavailableReason reason={reason}>
                {(unavailableProps) => (
                  <button
                    ref={(element) => {
                      if (element) steps.current.set(item, element);
                      else steps.current.delete(item);
                    }}
                    type="button"
                    {...unavailableProps}
                    aria-current={item === stage ? 'step' : undefined}
                    onClick={reason ? undefined : () => onStageChange(item)}
                    className={cn(STEP_CLASS, UNAVAILABLE_CLASS)}
                  >
                    <Icon className="size-4" />
                    {STAGE_LABELS[item]}
                  </button>
                )}
              </UnavailableReason>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
