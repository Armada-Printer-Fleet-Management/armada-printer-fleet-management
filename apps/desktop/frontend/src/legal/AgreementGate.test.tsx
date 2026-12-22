// @vitest-environment jsdom

import { create } from '@bufbuild/protobuf';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';

import { CurrentSessionSchema } from '../gen/desktop/v1/current_session_pb';
import {
  LegalDocumentKind,
  LegalDocumentSchema,
} from '../gen/legal/v1/legal_document_pb';
import {
  AcceptAgreementResponseSchema,
  ListOutstandingLegalDocumentsResponseSchema,
} from '../gen/server/v1/agreement_service_pb';
import { acceptAgreement, outstandingLegalDocuments } from '../ipc/legal';
import { session } from '../ipc/session';
import { SESSION_CHANGED_EVENT } from '../lib/session-events';
import { AgreementGate } from './AgreementGate';

// Only a document whose text ships can be accepted.
vi.mock('virtual:legal-documents', () => ({ default: { terms: 'The terms' } }));
vi.mock('../ipc/session', () => ({ session: vi.fn() }));
vi.mock('../ipc/legal', () => ({
  outstandingLegalDocuments: vi.fn(),
  acceptAgreement: vi.fn(),
}));

// jsdom has no showModal() or close(); these do the part the dialog relies on.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
  };
});

afterAll(() => {
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
});

afterEach(() => {
  cleanup();
  vi.mocked(session).mockReset();
  vi.mocked(outstandingLegalDocuments).mockReset();
});

const TERMS = create(LegalDocumentSchema, {
  kind: LegalDocumentKind.TERMS_OF_SERVICE,
  title: 'Terms of Service',
  effectiveDate: '2026-11-16',
  sha256: 'terms',
});

function signedInAs(email: string) {
  return create(CurrentSessionSchema, { session: { email } });
}

function outstanding(...documents: (typeof TERMS)[]) {
  return create(ListOutstandingLegalDocumentsResponseSchema, {
    legalDocuments: documents,
  });
}

function renderGate() {
  render(
    <AgreementGate>
      <p>The app</p>
    </AgreementGate>,
  );
}

it('shows the app without checking agreements while nobody is signed in', async () => {
  vi.mocked(session).mockResolvedValue(create(CurrentSessionSchema));

  renderGate();

  expect(await screen.findByText('The app')).toBeTruthy();
  expect(outstandingLegalDocuments).not.toHaveBeenCalled();
});

it('asks a signed-in user to accept outstanding documents before showing the app', async () => {
  vi.mocked(session).mockResolvedValue(signedInAs('student@example.com'));
  vi.mocked(outstandingLegalDocuments).mockResolvedValue(outstanding(TERMS));

  renderGate();

  expect(await screen.findByText(/Terms of Service/)).toBeTruthy();
  expect(screen.queryByText('The app')).toBeNull();
});

it('checks the agreements again when someone else signs in', async () => {
  vi.mocked(session).mockResolvedValue(signedInAs('student@example.com'));
  vi.mocked(outstandingLegalDocuments).mockResolvedValue(outstanding());
  renderGate();
  await screen.findByText('The app');

  vi.mocked(session).mockResolvedValue(signedInAs('staff@example.com'));
  vi.mocked(outstandingLegalDocuments).mockResolvedValue(outstanding(TERMS));
  act(() => {
    window.dispatchEvent(new Event(SESSION_CHANGED_EVENT));
  });

  expect(await screen.findByText(/Terms of Service/)).toBeTruthy();
  expect(screen.queryByText('The app')).toBeNull();
  expect(outstandingLegalDocuments).toHaveBeenCalledTimes(2);
});

it('keeps the app blocked when the session cannot be read, until a retry succeeds', async () => {
  vi.mocked(session).mockRejectedValueOnce(new Error('bridge failed'));
  vi.mocked(outstandingLegalDocuments).mockResolvedValue(outstanding(TERMS));
  renderGate();

  const retry = await screen.findByText('Retry');
  expect(screen.queryByText('The app')).toBeNull();

  vi.mocked(session).mockResolvedValue(signedInAs('student@example.com'));
  fireEvent.click(retry);

  expect(await screen.findByText(/Terms of Service/)).toBeTruthy();
  expect(screen.queryByText('The app')).toBeNull();
});

it('keeps the page as it is when someone signs in, blocked until they accept', async () => {
  vi.mocked(session).mockResolvedValue(create(CurrentSessionSchema));
  vi.mocked(acceptAgreement).mockResolvedValue(
    create(AcceptAgreementResponseSchema),
  );
  render(
    <AgreementGate>
      <input aria-label="Notes" />
    </AgreementGate>,
  );
  const notes = await screen.findByLabelText<HTMLInputElement>('Notes');
  fireEvent.change(notes, { target: { value: 'half written' } });

  vi.mocked(session).mockResolvedValue(signedInAs('student@example.com'));
  vi.mocked(outstandingLegalDocuments).mockResolvedValue(outstanding(TERMS));
  act(() => {
    window.dispatchEvent(new Event(SESSION_CHANGED_EVENT));
  });

  fireEvent.click(await screen.findByText('Accept All'));
  await waitFor(() => expect(document.querySelector('dialog')).toBeNull());

  expect(screen.getByLabelText('Notes')).toBe(notes);
  expect(notes.value).toBe('half written');
});
