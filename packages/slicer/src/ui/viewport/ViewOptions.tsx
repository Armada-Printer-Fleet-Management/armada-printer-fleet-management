import { EyeIcon, Popover, Toolbar, ToolbarButton } from '@armada/ui-kit';
import * as React from 'react';

export interface ViewOption {
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}

export interface ViewOptionsProps {
  /** The switches for what the current view draws. */
  options: readonly ViewOption[];
}

/**
 * The eye button at the top of the 3D view. It opens a panel of switches for what the current
 * stage draws, such as the model's edges or the layers above the current one.
 */
export function ViewOptions({ options }: ViewOptionsProps) {
  return (
    <Toolbar label="Display">
      <Popover
        label="View options"
        trigger={(triggerProps) => (
          <ToolbarButton
            {...triggerProps}
            label="View options"
            icon={EyeIcon}
            tooltipSide="right"
          />
        )}
      >
        <ul className="grid gap-1">
          {options.map((option) => (
            <li key={option.label}>
              <ViewOptionRow option={option} />
            </li>
          ))}
        </ul>
      </Popover>
    </Toolbar>
  );
}

function ViewOptionRow({ option }: { option: ViewOption }) {
  const id = React.useId();
  return (
    <label
      htmlFor={id}
      className="flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-2 text-sm text-foreground hover:bg-secondary-hover"
    >
      <input
        id={id}
        type="checkbox"
        checked={option.checked}
        onChange={(event) => option.onCheckedChange(event.target.checked)}
        className="size-4 cursor-pointer accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      />
      {option.label}
    </label>
  );
}
