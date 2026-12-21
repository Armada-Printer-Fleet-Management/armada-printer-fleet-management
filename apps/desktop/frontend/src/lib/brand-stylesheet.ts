import { announceBrandChange } from '@armada/ui-kit';

const styleElementId = 'armada-brand';

/** Puts the brand's CSS variables on the page, replacing any applied before. */
export function applyBrandStylesheet(css: string) {
  let style = document.getElementById(styleElementId);
  if (!style) {
    style = document.createElement('style');
    style.id = styleElementId;
    document.head.append(style);
  }
  style.textContent = css;
  announceBrandChange();
}

/**
 * Applies the cached brand at once, so the first paint never waits on the network, then the
 * server's copy once it arrives, if it differs.
 */
export async function applyBrandAtStartup(
  cached: string,
  latest: Promise<string>,
): Promise<void> {
  applyBrandStylesheet(cached);
  const css = await latest;
  if (css !== cached) applyBrandStylesheet(css);
}
