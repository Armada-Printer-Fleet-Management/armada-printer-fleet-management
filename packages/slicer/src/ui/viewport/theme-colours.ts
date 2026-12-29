import { Color, SRGBColorSpace } from 'three';

import type { ToolpathFeature } from '../../gen/print_preparation/slicing/v1/slice_summary_pb';
import { EXTRUDER_COLOURS, LINE_TYPES } from '../layers/line-types';

// A 2D canvas stores each colour channel as one byte.
const CANVAS_CHANNEL_MAX = 255;

/** The theme tokens the 3D view draws with, as CSS custom properties. */
export const VIEWPORT_TOKENS = {
  background: '--viewport-background',
  plate: '--plate',
  plateGrid: '--plate-grid',
  modelFace: '--model-face',
  modelSide: '--model-side',
  modelShade: '--model-shade',
  modelEdge: '--model-edge',
  buildVolume: '--build-volume',
  seam: '--line-seam',
} as const;

export type ViewportColours = Record<keyof typeof VIEWPORT_TOKENS, Color> & {
  /** Each line type's colour, by ToolpathFeature. */
  lines: ReadonlyMap<ToolpathFeature, Color>;
  /** One colour per extruder token, in order. */
  extruders: readonly Color[];
};

/**
 * Reads the tokens as colours WebGL can use. Each token is a light-dark() pair that only a computed
 * style resolves, and a computed colour may be in any CSS colour space, so each is painted onto one
 * canvas pixel and read back as sRGB bytes.
 */
export function readViewportColours(within: Element): ViewportColours {
  const probe = document.createElement('span');
  probe.hidden = true;
  within.appendChild(probe);
  const pixel = document.createElement('canvas').getContext('2d', {
    willReadFrequently: true,
  });
  const read = (token: string) => {
    probe.style.color = `var(${token})`;
    const colour = new Color();
    if (!pixel) return colour;
    pixel.clearRect(0, 0, 1, 1);
    pixel.fillStyle = getComputedStyle(probe).color;
    pixel.fillRect(0, 0, 1, 1);
    const [r = 0, g = 0, b = 0] = pixel.getImageData(0, 0, 1, 1).data;
    return colour.setRGB(
      r / CANVAS_CHANNEL_MAX,
      g / CANVAS_CHANNEL_MAX,
      b / CANVAS_CHANNEL_MAX,
      SRGBColorSpace,
    );
  };
  try {
    return {
      background: read(VIEWPORT_TOKENS.background),
      plate: read(VIEWPORT_TOKENS.plate),
      plateGrid: read(VIEWPORT_TOKENS.plateGrid),
      modelFace: read(VIEWPORT_TOKENS.modelFace),
      modelSide: read(VIEWPORT_TOKENS.modelSide),
      modelShade: read(VIEWPORT_TOKENS.modelShade),
      modelEdge: read(VIEWPORT_TOKENS.modelEdge),
      buildVolume: read(VIEWPORT_TOKENS.buildVolume),
      seam: read(VIEWPORT_TOKENS.seam),
      lines: new Map(
        LINE_TYPES.map((type) => [type.feature, read(type.token)]),
      ),
      extruders: EXTRUDER_COLOURS.map((colour) => read(colour.token)),
    };
  } finally {
    probe.remove();
  }
}

/** Calls back whenever the theme may have changed: the app's choice, a brand, or the system's. */
export function onThemeChange(callback: () => void): () => void {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme', 'style', 'class'],
  });
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  media.addEventListener('change', callback);
  return () => {
    observer.disconnect();
    media.removeEventListener('change', callback);
  };
}
