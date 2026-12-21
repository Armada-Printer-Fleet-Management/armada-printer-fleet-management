import { useSyncExternalStore } from 'react';

/** The installed brand's name and logos, which /api/brand.css declares on :root. */
export interface Brand {
  name?: string;
  logo?: { light: string; dark: string };
}

// The web app links the server's logo; the desktop embeds it, so it also draws offline.
const logoPrefixes = [
  '/api/brand/logo/',
  'data:image/svg+xml;base64,',
  'data:image/png;base64,',
];

const brandChangedEvent = 'armada:brand-changed';

// Matches  "Example Makerspace"  and  "A \"quoted\" name", the CSS string the brand import writes.
const cssString = /^\s*"((?:[^"\\]|\\.)*)"\s*$/;
// Matches  url("/api/brand/logo/light.svg?v=1a2b")  and  url("data:image/svg+xml;base64,PHN2Zy")
const cssUrl = /^\s*url\("([^"]*)"\)\s*$/;

function stringValue(value: string): string | undefined {
  const match = cssString.exec(value);
  return match?.[1]?.replace(/\\(.)/g, '$1');
}

function logoValue(value: string): string | undefined {
  const url = cssUrl.exec(value)?.[1];
  return logoPrefixes.some((prefix) => url?.startsWith(prefix))
    ? url
    : undefined;
}

export function installedBrand(
  root: HTMLElement = document.documentElement,
): Brand {
  const style = getComputedStyle(root);
  const name = stringValue(style.getPropertyValue('--brand-name'));
  const light = logoValue(style.getPropertyValue('--brand-logo-light'));
  const dark = logoValue(style.getPropertyValue('--brand-logo-dark'));
  return {
    ...(name ? { name } : {}),
    ...(light && dark ? { logo: { light, dark } } : {}),
  };
}

/** Tells components drawing the brand to read it again, after its stylesheet was replaced. */
export function announceBrandChange() {
  window.dispatchEvent(new Event(brandChangedEvent));
}

function subscribe(onChange: () => void) {
  window.addEventListener(brandChangedEvent, onChange);
  return () => window.removeEventListener(brandChangedEvent, onChange);
}

// useSyncExternalStore needs the same object back while the brand is unchanged.
let lastBrand: { key: string; brand: Brand } | undefined;

function brandSnapshot(): Brand {
  const brand = installedBrand();
  const key = JSON.stringify(brand);
  if (lastBrand?.key !== key) lastBrand = { key, brand };
  return lastBrand.brand;
}

/**
 * The installed brand, read again whenever announceBrandChange() runs: the desktop's stylesheet
 * can arrive from the server after the first render.
 */
export function useInstalledBrand(): Brand {
  return useSyncExternalStore(subscribe, brandSnapshot);
}
