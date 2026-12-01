import { useCallback, useState } from 'react';
import { Outlet } from 'react-router';

import { CurrentUserProvider } from '../lib/current-user';
import { NewPrintDialog } from './NewPrintDialog';
import { WebNavRail } from './WebNavRail';

export function AppLayout() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const closeDialog = useCallback(() => setDialogOpen(false), []);

  return (
    <CurrentUserProvider>
      <div className="flex h-screen bg-background text-foreground">
        <WebNavRail onNewPrint={() => setDialogOpen(true)} />
        <main className="relative min-w-0 flex-1 overflow-y-auto">
          <Outlet />
        </main>
        <NewPrintDialog open={dialogOpen} onClose={closeDialog} />
      </div>
    </CurrentUserProvider>
  );
}
