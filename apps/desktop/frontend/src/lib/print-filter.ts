import { PrintJobStatus } from '../gen/print_job/v1/print_job_pb';

export type PrintFilter = 'all' | 'submitted' | 'pending' | 'approved';

/** The choices, in the order they are listed. */
export const PRINT_FILTERS: readonly { value: PrintFilter; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'pending', label: 'Pending approval' },
  { value: 'approved', label: 'Approved' },
];

/** Every choice covers only prints still waiting, which are the ones a queue shows. */
export const FILTER_STATUSES: Record<PrintFilter, PrintJobStatus[]> = {
  all: [
    PrintJobStatus.SUBMITTED,
    PrintJobStatus.UNDER_REVIEW,
    PrintJobStatus.APPROVED,
  ],
  submitted: [PrintJobStatus.SUBMITTED],
  pending: [PrintJobStatus.UNDER_REVIEW],
  approved: [PrintJobStatus.APPROVED],
};

/** What a filter's prints are called when there are none of them. */
export const FILTERED_PRINTS: Record<Exclude<PrintFilter, 'all'>, string> = {
  submitted: 'submitted prints',
  pending: 'prints pending approval',
  approved: 'approved prints',
};
