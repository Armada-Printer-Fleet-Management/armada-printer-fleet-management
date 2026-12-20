import { PrintJobStatus } from '@armada/api-client';
import { BadgeTone } from '@armada/ui-kit';

export interface StatusLook {
  label: string;
  tone: BadgeTone;
}

const IN_PROGRESS: StatusLook = { label: 'In progress', tone: BadgeTone.INFO };

const LOOKS: Partial<Record<PrintJobStatus, StatusLook>> = {
  [PrintJobStatus.SUBMITTED]: { label: 'Submitted', tone: BadgeTone.NEUTRAL },
  [PrintJobStatus.IN_PROGRESS]: IN_PROGRESS,
  [PrintJobStatus.COMPLETED]: {
    label: 'Ready for pickup',
    tone: BadgeTone.SUCCESS,
  },
  [PrintJobStatus.REJECTED]: { label: 'Rejected', tone: BadgeTone.ERROR },
  [PrintJobStatus.NOT_PRINTED]: {
    label: 'Not printed',
    tone: BadgeTone.WARNING,
  },
};

/** How a status is shown. The tabs ask only for the statuses above; anything else that ever
 * arrives is shown as in progress rather than revealing what staff are doing. */
export function statusLook(status: PrintJobStatus): StatusLook {
  return LOOKS[status] ?? IN_PROGRESS;
}

export type PrintJobTab = 'active' | 'history';

/** The statuses each tab asks the server for. Drafts are left out: one still uploading looks the
 * same as one abandoned, and neither can be resumed from the list. */
export const TAB_STATUSES: Record<PrintJobTab, readonly PrintJobStatus[]> = {
  active: [PrintJobStatus.SUBMITTED, PrintJobStatus.IN_PROGRESS],
  history: [
    PrintJobStatus.COMPLETED,
    PrintJobStatus.REJECTED,
    PrintJobStatus.NOT_PRINTED,
  ],
};
