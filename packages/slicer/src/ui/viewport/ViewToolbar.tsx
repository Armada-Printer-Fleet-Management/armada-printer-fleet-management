import {
  BuildVolumeIcon,
  CrossSectionIcon,
  FitViewIcon,
  Toolbar,
  ToolbarButton,
} from '@armada/ui-kit';
import * as React from 'react';

// The cross-section opens halfway up the model.
const DEFAULT_CUT = 0.5;
const PERCENT = 100;

export interface ViewToolbarProps {
  onFit: () => void;
  buildVolumeVisible: boolean;
  onBuildVolumeVisibleChange: (visible: boolean) => void;
  /** The cut height as a share of the model's height, or unset when the cross-section is off. */
  crossSection: number | undefined;
  onCrossSectionChange: (fraction: number | undefined) => void;
  /** Tools that act on the model are disabled until one is open. */
  hasModel: boolean;
}

/** The 3D view's tools: fit, cross-section with its height, and the build volume outline. */
export function ViewToolbar({
  onFit,
  buildVolumeVisible,
  onBuildVolumeVisibleChange,
  crossSection,
  onCrossSectionChange,
  hasModel,
}: ViewToolbarProps) {
  const cutId = React.useId();
  const cutPercent = Math.round((crossSection ?? 0) * PERCENT);
  return (
    <div className="flex items-end gap-2">
      <Toolbar label="View tools">
        <ToolbarButton label="Fit to view" icon={FitViewIcon} onClick={onFit} />
        <ToolbarButton
          label="Cross-section"
          icon={CrossSectionIcon}
          pressed={crossSection !== undefined}
          disabled={!hasModel}
          onClick={() =>
            onCrossSectionChange(
              crossSection === undefined ? DEFAULT_CUT : undefined,
            )
          }
        />
        <ToolbarButton
          label="Build volume"
          icon={BuildVolumeIcon}
          pressed={buildVolumeVisible}
          onClick={() => onBuildVolumeVisibleChange(!buildVolumeVisible)}
        />
      </Toolbar>
      {crossSection !== undefined && hasModel && (
        <div className="flex h-12 items-center gap-3 rounded-lg border border-border bg-card px-3 shadow-sm">
          <label htmlFor={cutId} className="text-sm text-foreground">
            Cut height
          </label>
          <input
            id={cutId}
            type="range"
            min={0}
            max={PERCENT}
            value={cutPercent}
            aria-valuetext={`${cutPercent} % of the model's height`}
            onChange={(event) =>
              onCrossSectionChange(Number(event.target.value) / PERCENT)
            }
            className="w-32 cursor-pointer accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          />
          <span className="w-10 text-right font-mono text-sm text-foreground">
            {cutPercent} %
          </span>
        </div>
      )}
    </div>
  );
}
