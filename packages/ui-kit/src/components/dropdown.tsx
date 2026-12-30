import * as React from 'react';

import { CheckIcon } from '../icons/check-icon';
import { ChevronDownIcon } from '../icons/chevron-down-icon';
import type { IconProps } from '../icons/create-icon';
import { cn } from '../lib/utils';

export interface DropdownOption<V extends string> {
  value: V;
  label: string;
}

export interface DropdownProps<V extends string> extends Omit<
  React.HTMLAttributes<HTMLDivElement>,
  'onChange'
> {
  /** What is being chosen, such as "Filter". Shown before the choice. */
  label: string;
  icon?: React.ComponentType<IconProps>;
  options: readonly DropdownOption<V>[];
  value: V;
  onValueChange: (value: V) => void;
  disabled?: boolean;
  ref?: React.Ref<HTMLDivElement>;
}

/**
 * One choice from a list that opens on demand, styled by the theme where a native select's list
 * is not. Focus stays on the button; the arrow keys move a highlight through the options.
 */
export function Dropdown<V extends string>({
  label,
  icon: Icon,
  options,
  value,
  onValueChange,
  disabled = false,
  className,
  ref,
  ...props
}: DropdownProps<V>) {
  const id = React.useId();
  const [open, setOpen] = React.useState(false);
  const [highlighted, setHighlighted] = React.useState(0);
  const chosen = options.findIndex((option) => option.value === value);

  const openList = () => {
    setHighlighted(Math.max(chosen, 0));
    setOpen(true);
  };

  const choose = (index: number) => {
    const option = options[index];
    setOpen(false);
    if (option && option.value !== value) onValueChange(option.value);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const last = options.length - 1;
    const actions: Partial<Record<string, () => void>> = open
      ? {
          ArrowDown: () => setHighlighted(Math.min(highlighted + 1, last)),
          ArrowUp: () => setHighlighted(Math.max(highlighted - 1, 0)),
          Home: () => setHighlighted(0),
          End: () => setHighlighted(last),
          Enter: () => choose(highlighted),
          ' ': () => choose(highlighted),
          Escape: () => setOpen(false),
        }
      : { ArrowDown: openList, ArrowUp: openList };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  };

  return (
    <div ref={ref} className={cn('relative', className)} {...props}>
      <button
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-activedescendant={open ? `${id}-${highlighted}` : undefined}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
        className={cn(
          'flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-secondary px-2.5 text-xs font-semibold text-secondary-foreground hover:bg-secondary-hover hover:text-foreground',
          'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
          'disabled:cursor-not-allowed disabled:bg-secondary disabled:text-muted-foreground',
        )}
      >
        {Icon && <Icon className="size-3.5" />}
        <span>
          {label}: {options[chosen]?.label}
        </span>
        <ChevronDownIcon
          className={cn('size-3.5 transition-transform', open && 'rotate-180')}
        />
      </button>
      {open && (
        <div
          role="listbox"
          id={`${id}-list`}
          aria-label={label}
          className="absolute top-full left-0 z-10 mt-1 w-max min-w-full rounded-lg border bg-card p-1 text-card-foreground shadow-sm"
        >
          {options.map((option, index) => (
            // The button keeps focus and handles the keys, so the options only take the pointer.
            // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus -- see above
            <div
              key={option.value}
              role="option"
              id={`${id}-${index}`}
              aria-selected={index === chosen}
              // Keeps focus on the button, whose blur would close the list before the click.
              onMouseDown={(event) => event.preventDefault()}
              onPointerMove={() => setHighlighted(index)}
              onClick={() => choose(index)}
              className={cn(
                'flex h-8 cursor-pointer items-center gap-2 rounded-md px-2 text-xs',
                index === chosen && 'font-semibold',
                index === highlighted && 'bg-secondary text-foreground',
              )}
            >
              <CheckIcon
                className={cn('size-3.5', index !== chosen && 'invisible')}
              />
              {option.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
