import { ThemeProvider } from '@armada/ui-kit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { WebRouter } from './WebRouter';
import './index.css';
import { SessionProvider } from './lib/session-context';
import { setThemePreference, themePreference } from './lib/theme-preference';

const container = document.getElementById('root');
if (!container) throw new Error('Root element not found');
const root = createRoot(container);
const queryClient = new QueryClient();

root.render(
  <React.StrictMode>
    <ThemeProvider
      initialPreference={themePreference()}
      onPreferenceChange={setThemePreference}
    >
      <SessionProvider>
        <QueryClientProvider client={queryClient}>
          <WebRouter />
        </QueryClientProvider>
      </SessionProvider>
    </ThemeProvider>
  </React.StrictMode>,
);
