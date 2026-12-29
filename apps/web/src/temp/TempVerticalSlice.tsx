// TEMPORARY: the web app's entries on the shared vertical slice page. Delete this folder with
// packages/ui-kit/src/temp/.

import * as React from 'react';
import { TempVerticalSlicePage, type TempSliceSection } from '@armada/ui-kit';
import {
  createApiClient,
  type PrinterType,
  type PrintJob,
} from '@armada/api-client';
import { bundledPrint, samplePrintUrl } from '@armada/sample-prints';
import { tempSlicerActions, type TempPrinterType } from '@armada/slicer/temp';
import { loadSlicerEngine, slicerEngineUrl } from '@armada/slicer-engine';
import { PrintJobStatus } from '@armada/api-client/gen/print_job/v1/print_job_pb';
import { useSession } from '../lib/session-context';

type ApiClient = ReturnType<typeof createApiClient>;

// The same server with no token, to show what an anonymous caller gets.
const anonymous = createApiClient();

// What the server sent, trimmed to who owns each job and the status this caller sees.
function ownership(job: PrintJob) {
  return {
    printJobId: job.id?.value,
    ownerUserId: job.userId?.value,
    status: PrintJobStatus[job.status],
  };
}

export function TempVerticalSlice({
  printJobs,
  printers,
  slicerConfiguration,
}: Pick<ApiClient, 'printJobs' | 'printers' | 'slicerConfiguration'>) {
  const [printerTypes, setPrinterTypes] = React.useState<PrinterType[]>([]);
  const { session: user } = useSession();
  const signedInAs = user
    ? { name: user.profile.name, subject: user.profile.sub }
    : 'nobody: sign in first';

  React.useEffect(() => {
    printers
      .listPrinterTypes()
      .then((response) => setPrinterTypes(response.printerTypes))
      .catch(console.error);
  }, [printers]);

  const sections: TempSliceSection[] = [
    {
      title: 'Print jobs: scoped to the signed-in user',
      boundary: ['Web UI', 'ConnectRPC', 'Server', 'Users'],
      actions: [
        {
          label: 'ListPrintJobs as you',
          run: async () => {
            const { printJobs: jobs } = await printJobs.listPrintJobs({
              page: { pageSize: 100 },
            });
            return {
              signedInAs,
              owners: [...new Set(jobs.map((job) => job.userId?.value))],
              printJobs: jobs.map(ownership),
            };
          },
        },
        {
          label: 'GetPrintJob by ID',
          fields: [
            {
              name: 'printJobId',
              label:
                "Print job ID (try one of another user's from the desktop)",
            },
          ],
          run: async ({ printJobId = '' }) => {
            const { printJob } = await printJobs.getPrintJob({
              printJobId: { value: printJobId.trim() },
            });
            if (!printJob) throw new Error('The server sent no print job.');
            return { signedInAs, printJob: ownership(printJob) };
          },
        },
        {
          label: 'CreatePrintJob',
          run: async () => {
            const { printJob } = await printJobs.createPrintJob({
              userNotes: 'Created from the vertical slice page',
            });
            if (!printJob) throw new Error('The server sent no print job.');
            return { signedInAs, created: ownership(printJob) };
          },
        },
        {
          label: 'ListPrintJobs without a token',
          run: async () =>
            anonymous.printJobs.listPrintJobs({ page: { pageSize: 1 } }),
        },
      ],
    },
    {
      title: 'Slicer engine',
      boundary: ['Web UI', 'Slicer engine (WASM)'],
      actions: [
        {
          label: 'version',
          run: async () => ({
            version: (
              await loadSlicerEngine(slicerEngineUrl(import.meta.env.BASE_URL))
            ).version(),
          }),
        },
      ],
    },
    {
      title: 'Slicer',
      boundary: [
        'Web UI',
        'ConnectRPC',
        'Server (settings)',
        'Worker',
        'Slicer engine (WASM)',
      ],
      actions: tempSlicerActions({
        engineBase: import.meta.env.BASE_URL,
        printerTypes: printerTypes.map(tempPrinterType),
        sliceSettings: async ({ model }) => {
          const printerType = printerTypes.find((type) => type.model === model);
          const { sliceSettings } = await slicerConfiguration.getSliceSettings({
            printerType,
          });
          if (!sliceSettings) throw new Error('The server sent no settings.');
          return sliceSettings;
        },
        armada: bundledPrint('benchy-armada'),
        fileUrl: (print, file) =>
          samplePrintUrl(import.meta.env.BASE_URL, print, file),
      }),
    },
  ];

  return (
    <TempVerticalSlicePage
      className="mt-8"
      heading="Vertical slice — web"
      sections={sections}
    />
  );
}

function tempPrinterType(type: PrinterType): TempPrinterType {
  return {
    model: type.model,
    bedWidthMm: type.capabilities?.buildVolumeXMm ?? 0,
    bedDepthMm: type.capabilities?.buildVolumeYMm ?? 0,
  };
}
