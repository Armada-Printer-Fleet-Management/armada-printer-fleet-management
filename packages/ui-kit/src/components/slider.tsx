import type * as React from 'react';

import { cn } from '../lib/utils';

const PERCENT = 100;

type Orientation = 'horizontal' | 'vertical';

interface SliderBaseProps {
  min: number;
  max: number;
  step?: number;
  /** Vertical sliders put the maximum at the top, and the up arrow raises the value. */
  orientation?: Orientation;
  disabled?: boolean;
  /** What a screen reader says for a value, such as "Layer 12 of 300"; the number by default. */
  valueText?: (value: number) => string;
  className?: string;
}

export interface SliderProps extends SliderBaseProps {
  /** The slider's accessible name. */
  label: string;
  value: number;
  onValueChange: (value: number) => void;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
  ref?: React.Ref<HTMLInputElement>;
}

export interface RangeSliderProps extends SliderBaseProps {
  /** The lower thumb's accessible name. */
  lowLabel: string;
  /** The upper thumb's accessible name. */
  highLabel: string;
  value: readonly [low: number, high: number];
  onValueChange: (value: [low: number, high: number]) => void;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
}

// The native input carries value, keyboard and accessibility; only its thumb is drawn. A range
// slider stacks two inputs, so each thumb, never the input, takes the pointer.
const INPUT_CLASS = cn(
  'absolute inset-0 m-0 size-full cursor-pointer appearance-none bg-transparent focus-visible:outline-none disabled:cursor-not-allowed',
  '[&::-webkit-slider-runnable-track]:bg-transparent [&::-moz-range-track]:bg-transparent',
  '[&::-webkit-slider-thumb]:size-6 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-primary [&::-webkit-slider-thumb]:bg-card [&::-webkit-slider-thumb]:shadow-sm',
  '[&::-moz-range-thumb]:size-6 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-primary [&::-moz-range-thumb]:bg-card [&::-moz-range-thumb]:shadow-sm',
  'hover:[&::-webkit-slider-thumb]:bg-secondary-hover hover:[&::-moz-range-thumb]:bg-secondary-hover',
  // Browsers do not draw an outline on a range thumb, so its focus ring is a shadow: a gap in the
  // card colour, then the ring.
  'focus-visible:[&::-webkit-slider-thumb]:shadow-[0_0_0_2px_var(--card),0_0_0_4px_var(--ring)]',
  'focus-visible:[&::-moz-range-thumb]:shadow-[0_0_0_2px_var(--card),0_0_0_4px_var(--ring)]',
  'disabled:[&::-webkit-slider-thumb]:border-border disabled:[&::-moz-range-thumb]:border-border',
);

const STACKED_INPUT_CLASS =
  'pointer-events-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-moz-range-thumb]:pointer-events-auto';

// Laid out top to bottom with the start at the bottom, so the maximum sits at the top.
const VERTICAL_INPUT_CLASS = '[direction:rtl] [writing-mode:vertical-lr]';

function share(value: number, min: number, max: number) {
  return max > min ? ((value - min) / (max - min)) * PERCENT : 0;
}

function Track({
  orientation,
  from,
  to,
  disabled,
}: {
  orientation: Orientation;
  from: number;
  to: number;
  disabled: boolean;
}) {
  const vertical = orientation === 'vertical';
  return (
    <span
      aria-hidden
      className={cn(
        'pointer-events-none absolute rounded-full bg-secondary',
        vertical
          ? 'inset-y-3 left-1/2 w-1 -translate-x-1/2'
          : 'inset-x-3 top-1/2 h-1 -translate-y-1/2',
      )}
    >
      <span
        className={cn(
          'absolute rounded-full',
          disabled ? 'bg-border' : 'bg-primary',
          vertical ? 'inset-x-0' : 'inset-y-0',
        )}
        style={
          vertical
            ? { bottom: `${from}%`, height: `${to - from}%` }
            : { left: `${from}%`, width: `${to - from}%` }
        }
      />
    </span>
  );
}

function frameClass(orientation: Orientation, className: string | undefined) {
  return cn(
    'relative block',
    orientation === 'vertical'
      ? 'h-full min-h-24 w-10'
      : 'h-10 w-full min-w-24',
    className,
  );
}

/** One value from a range, dragged or stepped with the arrow keys. Built on a native range input. */
export function Slider({
  label,
  value,
  onValueChange,
  min,
  max,
  step = 1,
  orientation = 'horizontal',
  disabled = false,
  valueText,
  onKeyDown,
  className,
  ref,
}: SliderProps) {
  return (
    <span className={frameClass(orientation, className)}>
      <Track
        orientation={orientation}
        from={0}
        to={share(value, min, max)}
        disabled={disabled}
      />
      <input
        ref={ref}
        type="range"
        aria-label={label}
        aria-valuetext={valueText?.(value)}
        aria-orientation={orientation}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => onValueChange(Number(event.target.value))}
        onKeyDown={onKeyDown}
        className={cn(
          INPUT_CLASS,
          orientation === 'vertical' && VERTICAL_INPUT_CLASS,
        )}
      />
    </span>
  );
}

/** A low and a high value from a range, each with its own thumb. The low never passes the high. */
export function RangeSlider({
  lowLabel,
  highLabel,
  value: [low, high],
  onValueChange,
  min,
  max,
  step = 1,
  orientation = 'horizontal',
  disabled = false,
  valueText,
  onKeyDown,
  className,
}: RangeSliderProps) {
  // Both thumbs at the top would leave the low one covering the high one; raise the low one there
  // so it can still be dragged down.
  const lowOnTop = low === high && high === max;
  const inputClass = cn(
    INPUT_CLASS,
    STACKED_INPUT_CLASS,
    orientation === 'vertical' && VERTICAL_INPUT_CLASS,
  );
  const shared = {
    min,
    max,
    step,
    disabled,
    onKeyDown,
    'aria-orientation': orientation,
  } as const;
  return (
    <span className={frameClass(orientation, className)}>
      <Track
        orientation={orientation}
        from={share(low, min, max)}
        to={share(high, min, max)}
        disabled={disabled}
      />
      <input
        {...shared}
        type="range"
        aria-label={lowLabel}
        aria-valuetext={valueText?.(low)}
        value={low}
        onChange={(event) =>
          onValueChange([Math.min(Number(event.target.value), high), high])
        }
        className={cn(inputClass, lowOnTop && 'z-10')}
      />
      <input
        {...shared}
        type="range"
        aria-label={highLabel}
        aria-valuetext={valueText?.(high)}
        value={high}
        onChange={(event) =>
          onValueChange([low, Math.max(Number(event.target.value), low)])
        }
        className={inputClass}
      />
    </span>
  );
}
