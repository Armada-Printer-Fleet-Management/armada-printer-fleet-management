import { read } from '@armada/organization-info';
import { CheckFailedDialog, LegalAgreementGate } from '@armada/ui-kit';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import texts from 'virtual:legal-documents';

import type { LegalDocument } from '../gen/legal/v1/legal_document_pb';
import { OrganizationInfoSchema } from '../gen/organization/v1/organization_info_pb';
import { acceptAgreement, outstandingLegalDocuments } from '../ipc/legal';
import { session } from '../ipc/session';
import { SESSION_CHANGED_EVENT } from '../lib/session-events';
import { licenceNotices } from './documents';

const { title } = read(OrganizationInfoSchema);

async function loadOutstanding() {
  return (await outstandingLegalDocuments()).legalDocuments;
}

async function accept(document: LegalDocument) {
  await acceptAgreement({
    kind: document.kind,
    effectiveDate: document.effectiveDate,
  });
}

interface SignedIn {
  /** Undefined when nobody is signed in. */
  email: string | undefined;
  /** The last person signed in, kept through a sign-out. */
  lastEmail: string | undefined;
  /** Goes up when a different person signs in. */
  person: number;
}

function afterRead(
  previous: SignedIn | undefined,
  email: string | undefined,
): SignedIn {
  const lastEmail = previous?.lastEmail;
  const person = previous?.person ?? 0;
  const changed =
    email !== undefined && lastEmail !== undefined && email !== lastEmail;
  return {
    email,
    lastEmail: email ?? lastEmail,
    person: changed ? person + 1 : person,
  };
}

function useSignedIn() {
  // Undefined until the session is first read.
  const [signedIn, setSignedIn] = useState<SignedIn>();
  // Not the same as signed out: someone may be signed in without having accepted the documents.
  const [failed, setFailed] = useState(false);
  // Only the latest read counts, so a slow earlier one cannot replace its answer.
  const latestRead = useRef(0);

  const refresh = useCallback(() => {
    const thisRead = ++latestRead.current;
    session().then(
      ({ session: current }) => {
        if (thisRead !== latestRead.current) return;
        setFailed(false);
        setSignedIn((previous) => afterRead(previous, current?.email));
      },
      () => {
        if (thisRead === latestRead.current) setFailed(true);
      },
    );
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener(SESSION_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(SESSION_CHANGED_EVENT, refresh);
  }, [refresh]);

  // The dialog stays up until a read succeeds, so the app is never open on an unknown session.
  return { signedIn, failed, retry: refresh };
}

/**
 * Once someone is signed in, lets them use the app only after they accept every current legal
 * document that asks for acceptance. Signed out, the app renders as it is, so the login page
 * shows. If the session cannot be read, the app stays blocked and offers a retry.
 */
export function AgreementGate({ children }: { children: ReactNode }) {
  const { signedIn, failed, retry } = useSignedIn();
  return (
    <>
      {signedIn && (
        // Keyed by the person, so signing in keeps the page they are on, while signing in as
        // someone else starts afresh, with nothing of the last person's left on screen.
        <LegalAgreementGate
          key={signedIn.person}
          applicationTitle={title}
          texts={texts}
          loadOutstanding={loadOutstanding}
          accept={accept}
          notices={licenceNotices}
          signedOut={signedIn.email === undefined}
        >
          {children}
        </LegalAgreementGate>
      )}
      {failed && (
        <CheckFailedDialog
          title="Could not check who is signed in"
          description={`${title} needs to know this before it opens.`}
          onRetry={retry}
        >
          Try again. If this keeps happening, restart {title}.
        </CheckFailedDialog>
      )}
    </>
  );
}
