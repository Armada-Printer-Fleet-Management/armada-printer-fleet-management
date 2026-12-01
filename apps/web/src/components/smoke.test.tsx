// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FileDetails, SubmissionFeedback } from './NewPrintDialog';

afterEach(cleanup);

describe('web test harness', () => {
  it('renders a component and finds its text', () => {
    render(<FileDetails file={null} />);
    expect(screen.getByText('No file selected.')).toBeDefined();
  });

  it('responds to a click', async () => {
    const onClose = vi.fn();
    render(
      <SubmissionFeedback state={{ phase: 'success' }} onClose={onClose} />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('finds content by its accessible role', () => {
    render(
      <SubmissionFeedback state={{ phase: 'uploading' }} onClose={() => {}} />,
    );
    expect(screen.getByRole('status').textContent).toBe(
      'Uploading your file...',
    );
  });
});
