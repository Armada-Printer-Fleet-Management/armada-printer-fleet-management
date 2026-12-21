import * as React from 'react';

import { cn } from '../lib/utils';
import { useInstalledBrand } from '../theme/brand';
import { useTheme } from '../theme/theme-provider';

// Vite bundles a file named this way and rewrites the URL, so no import type is needed.
const armadaLogoDark = new URL(
  '../assets/armada-logo-dark.svg',
  import.meta.url,
).href;
const armadaLogoLight = new URL(
  '../assets/armada-logo-light.svg',
  import.meta.url,
).href;

export type OrganizationLogoProps = Omit<
  React.ImgHTMLAttributes<HTMLImageElement>,
  'src'
>;

/**
 * The installed brand's logo for the current theme, or the Armada logo without one. Needs a
 * ThemeProvider above it.
 */
const OrganizationLogo = React.forwardRef<
  HTMLImageElement,
  OrganizationLogoProps
>(({ className, alt, ...props }, ref) => {
  const { theme } = useTheme();
  const brand = useInstalledBrand();
  const logo = brand.logo ?? { light: armadaLogoLight, dark: armadaLogoDark };
  return (
    <img
      ref={ref}
      src={theme === 'dark' ? logo.dark : logo.light}
      alt={alt ?? brand.name ?? 'Organization logo'}
      className={cn('size-10 shrink-0', className)}
      {...props}
    />
  );
});
OrganizationLogo.displayName = 'OrganizationLogo';

export { OrganizationLogo };
