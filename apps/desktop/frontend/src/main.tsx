import {
  type ThemePreference,
  ThemeProvider,
  ToastProvider,
} from '@armada/ui-kit';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrandSetupGate } from './components/BrandSetupGate';
import { DesktopRouter } from './DesktopRouter';
import {
  brandStylesheet,
  refreshBrandStylesheet,
} from './ipc/brand-stylesheet';
import { AgreementGate } from './legal/AgreementGate';
import { SessionProvider } from './lib/session-context';
import { applyBrandAtStartup } from './lib/brand-stylesheet';
import { setThemePreference, themePreference } from './lib/theme-preference';
import './index.css';

const root = document.getElementById('root');
if (!root) throw new Error('#root element is missing from index.html');

const render = (
  initialPreference: ThemePreference,
  brandSetup: Promise<unknown> | null,
) => {
  createRoot(root).render(
    <StrictMode>
      <ThemeProvider
        initialPreference={initialPreference}
        onPreferenceChange={setThemePreference}
      >
        <ToastProvider>
          <BrandSetupGate setup={brandSetup}>
            <SessionProvider>
              <AgreementGate>
                <DesktopRouter />
              </AgreementGate>
            </SessionProvider>
          </BrandSetupGate>
        </ToastProvider>
      </ThemeProvider>
    </StrictMode>,
  );
};

// Read before the first render, so the app never paints in the wrong theme or without its brand.
// Until then the page follows the OS. The cached brand draws at once; a newer one from the server
// replaces it as soon as it arrives. A first launch has no cache, so it says it is setting up.
// If the backend cannot answer, the app still draws, in the default theme.
const noCachedBrand = { css: '', cached: true };

void Promise.all([
  themePreference(),
  brandStylesheet().catch(() => noCachedBrand),
]).then(([preference, cached]) => {
  const applied = applyBrandAtStartup(
    cached.css,
    refreshBrandStylesheet().then(({ css }) => css),
  );
  render(preference, cached.cached ? null : applied);
});
