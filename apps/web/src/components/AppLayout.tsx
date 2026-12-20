import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { Outlet } from 'react-router';

import { PRINT_JOBS_KEY } from '../lib/print-jobs';
import type { LayoutContext } from '../pages/MyPrintsPage';
import { NewPrintDialog } from './NewPrintDialog';
import { Sidebar } from './Sidebar';

export function AppLayout() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const closeDialog = useCallback(() => setDialogOpen(false), []);
  const queryClient = useQueryClient();
  // Whether it worked or not: a submission whose response was lost may still have gone through.
  const refreshPrintJobs = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: PRINT_JOBS_KEY });
  }, [queryClient]);
  const context = useMemo<LayoutContext>(
    () => ({ openNewPrint: () => setDialogOpen(true) }),
    [],
  );

  return (
    <div className="flex h-screen bg-background text-foreground">
      <Sidebar onNewPrint={() => setDialogOpen(true)} />
      <main className="relative min-w-0 flex-1 overflow-y-auto">
        <Outlet context={context} />
      </main>
      <NewPrintDialog
        open={dialogOpen}
        onClose={closeDialog}
        onSubmissionEnd={refreshPrintJobs}
      />
    </div>
  );
}
