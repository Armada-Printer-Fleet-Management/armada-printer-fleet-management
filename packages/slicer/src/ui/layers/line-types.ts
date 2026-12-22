import { ToolpathFeature } from '../../gen/print_preparation/slicing/v1/slice_summary_pb';

/** One kind of toolpath as the layer view shows it: its name, colour token and legend swatch. */
export interface LineType {
  feature: ToolpathFeature;
  label: string;
  /** The theme token the 3D view draws it with. */
  token: string;
  /** The legend swatch's fill, the same token as a Tailwind class. */
  swatchClass: string;
  /** Always listed in the legend, even when the print has none of it, as the mockup shows. */
  alwaysListed: boolean;
}

/** Every line type in legend order. */
export const LINE_TYPES: readonly LineType[] = [
  {
    feature: ToolpathFeature.OUTER_WALL,
    label: 'Outer wall',
    token: '--line-outer-wall',
    swatchClass: 'bg-line-outer-wall',
    alwaysListed: true,
  },
  {
    feature: ToolpathFeature.INNER_WALL,
    label: 'Inner wall',
    token: '--line-inner-wall',
    swatchClass: 'bg-line-inner-wall',
    alwaysListed: true,
  },
  {
    feature: ToolpathFeature.INFILL,
    label: 'Infill',
    token: '--line-infill',
    swatchClass: 'bg-line-infill',
    alwaysListed: true,
  },
  {
    feature: ToolpathFeature.SKIN,
    label: 'Top / bottom',
    token: '--line-top-bottom',
    swatchClass: 'bg-line-top-bottom',
    alwaysListed: true,
  },
  {
    feature: ToolpathFeature.SKIRT_BRIM,
    label: 'Skirt / brim',
    token: '--line-skirt',
    swatchClass: 'bg-line-skirt',
    alwaysListed: true,
  },
  {
    feature: ToolpathFeature.SUPPORT,
    label: 'Support',
    token: '--line-support',
    swatchClass: 'bg-line-support',
    alwaysListed: true,
  },
  {
    feature: ToolpathFeature.SUPPORT_INTERFACE,
    label: 'Support interface',
    token: '--line-support-interface',
    swatchClass: 'bg-line-support-interface',
    alwaysListed: false,
  },
  {
    feature: ToolpathFeature.PRIME_TOWER,
    label: 'Prime tower',
    token: '--line-prime-tower',
    swatchClass: 'bg-line-prime-tower',
    alwaysListed: false,
  },
  {
    feature: ToolpathFeature.EXTRUSION_UNKNOWN,
    label: 'Other extrusion',
    token: '--line-unknown',
    swatchClass: 'bg-line-unknown',
    alwaysListed: false,
  },
  {
    feature: ToolpathFeature.TRAVEL,
    label: 'Travel',
    token: '--line-travel',
    swatchClass: 'bg-line-travel',
    alwaysListed: true,
  },
];

/** Hidden when a print opens: travel and support would hide the part they surround. */
export const INITIALLY_HIDDEN: ReadonlySet<ToolpathFeature> = new Set([
  ToolpathFeature.TRAVEL,
  ToolpathFeature.SUPPORT,
  ToolpathFeature.SUPPORT_INTERFACE,
]);

export function lineType(feature: ToolpathFeature): LineType | undefined {
  return LINE_TYPES.find((type) => type.feature === feature);
}

/** One colour per extruder; a print with more extruders than colours repeats them. */
export const EXTRUDER_COLOURS = [
  { token: '--extruder-0', swatchClass: 'bg-extruder-0' },
  { token: '--extruder-1', swatchClass: 'bg-extruder-1' },
  { token: '--extruder-2', swatchClass: 'bg-extruder-2' },
  { token: '--extruder-3', swatchClass: 'bg-extruder-3' },
] as const;

export function extruderColour(extruder: number) {
  // The modulo keeps the index in range, so the lookup always finds a colour.
  return (
    EXTRUDER_COLOURS[extruder % EXTRUDER_COLOURS.length] ?? EXTRUDER_COLOURS[0]
  );
}

/** What the toolpaths are coloured by. */
export type ColourBy = 'line-type' | 'extruder';
