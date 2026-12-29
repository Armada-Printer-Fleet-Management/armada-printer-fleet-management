import { requestFailure } from '@armada/api-client';
import type { LegalDocument } from '@armada/api-client/gen/legal/v1/legal_document_pb';
import { OrganizationInfoSchema } from '@armada/api-client/gen/organization/v1/organization_info_pb';
import { read } from '@armada/organization-info';
import { LegalAgreementGate } from '@armada/ui-kit';
import { type ReactNode } from 'react';
import texts from 'virtual:legal-documents';

import { apiClient } from '../lib/api';
import { useSession } from '../lib/session-context';
import { licenceNotices } from './documents';

const { title } = read(OrganizationInfoSchema);

// The server reads the user from the access token, so no request names them.
async function loadOutstanding() {
  const response = await apiClient.agreements.listOutstandingLegalDocuments({});
  return response.legalDocuments;
}

async function accept(document: LegalDocument) {
  await apiClient.agreements.acceptAgreement({
    kind: document.kind,
    effectiveDate: document.effectiveDate,
  });
}

/**
 * Once someone is signed in, renders the app only after they accept every current legal document
 * that asks for acceptance. Signed out, the app renders as it is.
 */
export function AgreementGate({ children }: { children: ReactNode }) {
  const { session: user, loading } = useSession();
  if (loading) return null;
  if (!user) return <>{children}</>;
  // Keyed by the user, so signing in as someone else checks their agreements afresh.
  return (
    <LegalAgreementGate
      key={user.profile.sub}
      applicationTitle={title}
      texts={texts}
      loadOutstanding={loadOutstanding}
      accept={accept}
      notices={licenceNotices}
      classifyFailure={requestFailure}
    >
      {children}
    </LegalAgreementGate>
  );
}
