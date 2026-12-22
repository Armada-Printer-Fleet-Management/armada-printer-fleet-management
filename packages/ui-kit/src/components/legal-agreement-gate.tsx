import * as React from 'react';

import {
  type RequestFailure,
  requestFailureMessage,
} from '../lib/request-failure';
import { CheckFailedDialog } from './check-failed-dialog';
import { cn } from '../lib/utils';
import { LegalAgreementDialog } from './legal-agreement-dialog';

/** The fields of a legal document the gate shows. The generated LegalDocument message fits. */
export interface LegalDocumentView {
  title: string;
  effectiveDate: string;
  sha256: string;
}

export interface LegalAgreementGateProps<Document extends LegalDocumentView> {
  applicationTitle: string;
  /** Each document's text this build ships, keyed by its SHA-256. */
  texts: Readonly<Record<string, string>>;
  /** The documents the user has not accepted yet. */
  loadOutstanding: () => Promise<Document[]>;
  /** Records that the user accepted one of them. */
  accept: (document: Document) => Promise<void>;
  /** Documents shown for information beside the ones to accept, such as the licence. */
  notices?: Document[];
  /** Why loadOutstanding failed, from what it threw. Keep it stable, such as module level. */
  classifyFailure?: (error: unknown) => RequestFailure;
  /**
   * True while nobody is signed in: the app shows without a check. The check starts when this
   * turns false, over the page the user is on. Leave it out if the gate only renders signed in.
   */
  signedOut?: boolean;
  children: React.ReactNode;
}

type State<Document> =
  | { kind: 'checking' }
  | { kind: 'failed'; failure: RequestFailure }
  | { kind: 'ready'; outstanding: Document[] };

// Module level, so the load effect does not rerun on every render.
const anyFailure = (): RequestFailure => 'other';

/**
 * Renders the app only once every current legal document that asks for acceptance is accepted,
 * listing the notices beside them. If they cannot be checked, the app stays blocked and offers
 * a retry. An app that is already showing stays mounted behind the check, so the page keeps its
 * state.
 */
export function LegalAgreementGate<Document extends LegalDocumentView>({
  applicationTitle,
  texts,
  loadOutstanding,
  accept,
  notices = [],
  classifyFailure = anyFailure,
  signedOut = false,
  children,
}: LegalAgreementGateProps<Document>) {
  const [state, setState] = React.useState<State<Document>>({
    kind: 'checking',
  });
  const [accepting, setAccepting] = React.useState(false);
  const [error, setError] = React.useState<string>();

  // Only the latest check counts, so one started for an earlier sign-in cannot open the app.
  const latestCheck = React.useRef(0);

  const abandonCheck = React.useCallback(() => {
    latestCheck.current++;
  }, []);

  const load = React.useCallback(() => {
    const thisCheck = ++latestCheck.current;
    const settle = (result: State<Document>) => {
      if (thisCheck === latestCheck.current) setState(result);
    };
    void loadOutstanding().then(
      (outstanding) => settle({ kind: 'ready', outstanding }),
      (error: unknown) =>
        settle({ kind: 'failed', failure: classifyFailure(error) }),
    );
  }, [loadOutstanding, classifyFailure]);

  React.useEffect(() => {
    if (signedOut) return;
    load();
    return () => {
      abandonCheck();
      setError(undefined);
      setState({ kind: 'checking' });
    };
  }, [signedOut, load, abandonCheck]);

  const retry = () => {
    setState({ kind: 'checking' });
    load();
  };

  const toShown = (document: Document) => ({
    title: document.title,
    effectiveDate: document.effectiveDate,
    text: texts[document.sha256],
  });

  const onAcceptAll = (outstanding: Document[]) => {
    const thisCheck = latestCheck.current;
    setAccepting(true);
    setError(undefined);
    // Each one that is saved leaves the list, so a retry after a failure sends only the rest.
    void Promise.allSettled(
      outstanding.map((document) => accept(document)),
    ).then((results) => {
      setAccepting(false);
      if (thisCheck !== latestCheck.current) return;
      const left = outstanding.filter(
        (_, i) => results[i]?.status !== 'fulfilled',
      );
      setState({ kind: 'ready', outstanding: left });
      if (left.length > 0) {
        setError(
          'Your acceptance could not be saved. Check your connection, then accept again.',
        );
      }
    });
  };

  const allowed =
    signedOut || (state.kind === 'ready' && state.outstanding.length === 0);
  const [shown, setShown] = React.useState(allowed);
  if (allowed && !shown) setShown(true);

  const checking = !allowed && state.kind === 'checking';

  return (
    <>
      {(allowed || shown) && (
        // The dialogs block the page themselves. Leaving inert off then keeps a sign-in prompt
        // inside the page usable if it opens over them.
        <div className="contents" inert={checking}>
          {children}
        </div>
      )}
      {checking && (
        <p
          role="status"
          className={cn(
            'text-sm',
            shown
              ? 'fixed inset-x-0 top-4 z-50 mx-auto w-fit rounded-lg border bg-card px-4 py-2 text-card-foreground shadow-lg'
              : 'p-6 text-muted-foreground',
          )}
        >
          Checking the agreements for {applicationTitle}…
        </p>
      )}
      {!allowed && state.kind === 'failed' && (
        <CheckFailedDialog
          title="Could not check the agreements"
          description={`${applicationTitle} needs to confirm you have accepted its agreements before it opens.`}
          onRetry={retry}
        >
          {requestFailureMessage(state.failure)}
        </CheckFailedDialog>
      )}
      {!allowed && state.kind === 'ready' && (
        <LegalAgreementDialog
          applicationTitle={applicationTitle}
          documents={state.outstanding.map(toShown)}
          notices={notices.map(toShown)}
          onAcceptAll={() => onAcceptAll(state.outstanding)}
          accepting={accepting}
          error={error}
        />
      )}
    </>
  );
}
