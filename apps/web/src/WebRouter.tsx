import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';

import { AppLayout } from './components/AppLayout';
import { AgreementGate } from './legal/AgreementGate';
import { HelpPage } from './pages/HelpPage';
import { HomePage } from './pages/HomePage';
import { MyPrintsPage } from './pages/MyPrintsPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { TrainingPage } from './pages/TrainingPage';
import { routePaths } from './routes';
import { SignInCallbackPage } from './pages/SignInCallbackPage';

// Written as a literal DEV check so Vite removes the import, and with it the dev tools code,
// from the production bundle.
const TempPage = import.meta.env.DEV
  ? lazy(() =>
      import('./pages/TempPage').then((m) => ({ default: m.TempPage })),
    )
  : null;

// Loaded on first visit, so the 3D library stays out of the bundle every other page downloads.
const SlicerPage = lazy(() =>
  import('./pages/SlicerPage').then((m) => ({ default: m.SlicerPage })),
);

export function WebRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path={routePaths.signInCallback.path}
          element={<SignInCallbackPage />}
        />
        {/* The sign-in callback above is never gated, so signing in always completes. */}
        {/* The slicer uses the whole window, so it sits outside the sidebar layout. */}
        <Route
          path={routePaths.slicer.path}
          element={
            <AgreementGate>
              <Suspense
                fallback={
                  <p
                    role="status"
                    className="flex h-screen items-center justify-center text-muted-foreground"
                  >
                    Opening the slicer…
                  </p>
                }
              >
                <SlicerPage />
              </Suspense>
            </AgreementGate>
          }
        />
        <Route
          element={
            <AgreementGate>
              <AppLayout />
            </AgreementGate>
          }
        >
          <Route index element={<HomePage />} />
          <Route path={routePaths.myPrints.path} element={<MyPrintsPage />} />
          <Route path={routePaths.training.path} element={<TrainingPage />} />
          <Route path={routePaths.help.path} element={<HelpPage />} />
          {TempPage && (
            <Route
              path={routePaths.temp.path}
              element={
                <Suspense fallback={null}>
                  <TempPage />
                </Suspense>
              }
            />
          )}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
