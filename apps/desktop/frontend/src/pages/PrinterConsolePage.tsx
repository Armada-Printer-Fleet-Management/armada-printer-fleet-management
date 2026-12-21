import {
  Badge,
  BadgeTone,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@armada/ui-kit';
import { timestampDate } from '@bufbuild/protobuf/wkt';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';

import type {
  PrinterConsoleDiagnostics,
  PrinterConsoleFeatures,
  PrinterConsoleStatus,
} from '../gen/desktop/v1/printer_console_pb';
import { PrinterConsoleSound } from '../gen/desktop/v1/printer_console_pb';
import { PrinterStatus } from '../gen/fleet/v1/printer_pb';
import {
  cancelPrinterConsolePrint,
  connectPrinterConsole,
  disconnectPrinterConsole,
  pausePrinterConsolePrint,
  playPrinterConsoleSound,
  printerConsoleDiagnostics,
  printerConsoleFeatures,
  printerConsoleModels,
  printerConsoleStatus,
  resumePrinterConsolePrint,
  startPrinterConsolePrint,
  uploadPrinterConsoleFile,
} from '../ipc/printer-console';
import { routePaths } from '../routes';

type Outcome = { tone: 'ok' | 'error'; text: string } | null;

const buttonBase =
  'w-fit rounded-md px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50';
const primaryButton = `${buttonBase} bg-primary text-primary-foreground hover:bg-primary-hover`;
const secondaryButton = `${buttonBase} border border-border bg-background text-foreground hover:bg-foreground/5`;
const dangerButton = `${buttonBase} bg-error text-error-foreground hover:bg-error/90`;
const inputClass =
  'w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

const STATUS_LABELS: Record<PrinterStatus, string> = {
  [PrinterStatus.UNSPECIFIED]: 'Unknown',
  [PrinterStatus.OFFLINE]: 'Offline',
  [PrinterStatus.IDLE]: 'Idle',
  [PrinterStatus.PRINTING]: 'Printing',
  [PrinterStatus.FINISHED]: 'Finished',
  [PrinterStatus.ERROR]: 'Error',
  [PrinterStatus.BUSY]: 'Busy',
  [PrinterStatus.PAUSED]: 'Paused',
};

const STATUS_TONES: Record<PrinterStatus, BadgeTone> = {
  [PrinterStatus.UNSPECIFIED]: BadgeTone.NEUTRAL,
  [PrinterStatus.OFFLINE]: BadgeTone.NEUTRAL,
  [PrinterStatus.IDLE]: BadgeTone.NEUTRAL,
  [PrinterStatus.PRINTING]: BadgeTone.INFO,
  [PrinterStatus.FINISHED]: BadgeTone.SUCCESS,
  [PrinterStatus.ERROR]: BadgeTone.ERROR,
  [PrinterStatus.BUSY]: BadgeTone.WARNING,
  [PrinterStatus.PAUSED]: BadgeTone.WARNING,
};

// A value no model name can take, as model names are letters, digits, '.', '_' and '-'.
const OTHER_MODEL = ' other';

const SOUNDS = [
  { sound: PrinterConsoleSound.BEEP, label: 'Beep' },
  { sound: PrinterConsoleSound.TUNE, label: 'Tune' },
  { sound: PrinterConsoleSound.CONFIRM, label: 'Confirm beep' },
  { sound: PrinterConsoleSound.ERROR, label: 'Error beep' },
] as const;

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

/** Runs one printer command at a time and keeps what it said, for the card that ran it. */
function useCommand() {
  const [busy, setBusy] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(null);

  async function run(label: string, command: () => Promise<string>) {
    setBusy(label);
    setOutcome(null);
    try {
      setOutcome({ tone: 'ok', text: await command() });
    } catch (error: unknown) {
      setOutcome({
        tone: 'error',
        text: `${label} failed: ${errorMessage(error)}`,
      });
    } finally {
      setBusy(null);
    }
  }

  return { busy, outcome, run };
}

export function PrinterConsolePage() {
  const [host, setHost] = useState('');
  const [connectedHost, setConnectedHost] = useState<string | null>(null);
  const connection = useCommand();
  const connected = connectedHost !== null;

  return (
    <section className="grid grid-cols-1 gap-6">
      <header className="grid grid-cols-1 gap-1">
        <h1 className="text-3xl font-bold">
          {routePaths.printerConsole.label}
        </h1>
        <p className="text-muted-foreground">
          Run each printer command by hand on one printer, straight over its
          network API. Nothing here updates on its own.
        </p>
      </header>
      <ConnectionCard
        host={host}
        onHostChange={setHost}
        connectedHost={connectedHost}
        command={connection}
        onConnected={setConnectedHost}
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <StatusCard connected={connected} />
        <PrintCard connected={connected} />
        <DetailsCard connected={connected} />
        <SoundsCard connected={connected} />
      </div>
    </section>
  );
}

function ConnectionCard({
  host,
  onHostChange,
  connectedHost,
  command,
  onConnected,
}: {
  host: string;
  onHostChange: (host: string) => void;
  connectedHost: string | null;
  command: ReturnType<typeof useCommand>;
  onConnected: (host: string | null) => void;
}) {
  const [user, setUser] = useState('maker');
  const [password, setPassword] = useState('');
  const model = useModelChoice();

  function handleConnect(event: FormEvent) {
    event.preventDefault();
    // Connecting drops any earlier connection first, so a failed attempt leaves none.
    onConnected(null);
    void command.run('Connect', async () => {
      const response = await connectPrinterConsole({
        host,
        user,
        password,
        printerModel: model.printerModel,
      });
      onConnected(response.host);
      setPassword('');
      return response.soundError
        ? `Connected to ${response.host}. Confirmation sound not played: ${response.soundError}.`
        : `Connected to ${response.host}. Confirmation sound played.`;
    });
  }

  function handleDisconnect() {
    void command.run('Disconnect', async () => {
      await disconnectPrinterConsole();
      onConnected(null);
      return 'Disconnected. The login is forgotten.';
    });
  }

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="text-xl">Printer</CardTitle>
        <CardDescription>
          The printer&apos;s IPv4 address, the user and password shown on its
          network settings screen, and its model. Connecting plays the
          confirmation sound, but only on an idle or finished printer. The
          password stays in memory until you disconnect or close the app.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form className="grid grid-cols-1 gap-4" onSubmit={handleConnect}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Field label="IPv4 address">
              <input
                className={inputClass}
                value={host}
                onChange={(event) => onHostChange(event.target.value)}
                placeholder="192.168.1.50"
                inputMode="decimal"
                autoComplete="off"
                required
              />
            </Field>
            <Field label="User">
              <input
                className={inputClass}
                value={user}
                onChange={(event) => setUser(event.target.value)}
                autoComplete="username"
                required
              />
            </Field>
            <Field label="Password">
              <input
                className={inputClass}
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                required
              />
            </Field>
            <ModelField model={model} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              className={primaryButton}
              disabled={command.busy !== null || !model.printerModel.trim()}
            >
              {command.busy === 'Connect' ? 'Connecting…' : 'Connect'}
            </button>
            <button
              type="button"
              className={secondaryButton}
              onClick={handleDisconnect}
              disabled={connectedHost === null || command.busy !== null}
            >
              Disconnect
            </button>
            {connectedHost !== null && (
              <Badge tone={BadgeTone.SUCCESS}>
                Connected to {connectedHost}
              </Badge>
            )}
          </div>
          <OutcomeText outcome={command.outcome} />
        </form>
      </CardContent>
    </Card>
  );
}

function StatusCard({ connected }: { connected: boolean }) {
  const command = useCommand();
  const [status, setStatus] = useState<PrinterConsoleStatus | null>(null);

  function handleRead() {
    void command.run('Read status', async () => {
      const reading = await printerConsoleStatus();
      setStatus(reading);
      return 'Status read.';
    });
  }

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="text-xl">Status</CardTitle>
        <CardDescription>
          A snapshot taken when you press Read status. It does not update on its
          own.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-4">
        <NotConnectedNote connected={connected} />
        <button
          type="button"
          className={primaryButton}
          onClick={handleRead}
          disabled={!connected || command.busy !== null}
        >
          {command.busy ? 'Reading…' : 'Read status'}
        </button>
        <StatusSnapshot status={status} />
        <OutcomeText
          outcome={command.outcome?.tone === 'error' ? command.outcome : null}
        />
      </CardContent>
    </Card>
  );
}

function StatusSnapshot({ status }: { status: PrinterConsoleStatus | null }) {
  const percent = status?.progressPercent;
  return (
    <div className="grid grid-cols-1 gap-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {status ? (
          <Badge tone={STATUS_TONES[status.status]}>
            {STATUS_LABELS[status.status]}
          </Badge>
        ) : (
          <span className="text-muted-foreground">Not read yet</span>
        )}
        {status?.filename && (
          <span className="font-mono break-all">{status.filename}</span>
        )}
      </div>
      <div
        role="progressbar"
        aria-label="Print progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-3 w-full overflow-hidden rounded-full bg-secondary"
      >
        <div
          className="h-full rounded-full bg-primary"
          style={{ width: `${percent ?? 0}%` }}
        />
      </div>
      <p className="text-sm text-muted-foreground">
        {percent === undefined ? 'No progress reported' : `${percent}%`}
        {status?.observedAt &&
          ` · read at ${timestampDate(status.observedAt).toLocaleTimeString()}`}
      </p>
    </div>
  );
}

type Confirmation = {
  title: string;
  description: string;
  action: string;
  // A step that cannot be undone keeps the danger style on its confirm button.
  destructive?: boolean;
  run: () => void;
};

function PrintCard({ connected }: { connected: boolean }) {
  const command = useCommand();
  const [filename, setFilename] = useState('');
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const disabled = !connected || command.busy !== null;

  function handleUpload() {
    void command.run('Upload', async () => {
      const upload = await uploadPrinterConsoleFile();
      if (upload.cancelled) return 'No file chosen.';
      setFilename(upload.filename);
      return `Uploaded ${upload.filename}. Press Start to print it.`;
    });
  }

  function confirmStart() {
    setConfirmation({
      title: 'Start a real print?',
      description: `The printer starts printing ${filename} now. Check that the bed is clear and filament is loaded.`,
      action: 'Start print',
      run: () =>
        void command.run('Start', async () => {
          await startPrinterConsolePrint({ filename });
          return `Start sent for ${filename}. Read the status to see it printing.`;
        }),
    });
  }

  function confirmCancel() {
    setConfirmation({
      title: 'Cancel the print?',
      description:
        'The printer stops its current print. A cancelled print cannot be resumed.',
      action: 'Cancel print',
      destructive: true,
      run: () =>
        void command.run('Cancel', async () => {
          await cancelPrinterConsolePrint();
          return 'Cancel sent. Read the status to confirm the printer stopped.';
        }),
    });
  }

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="text-xl">Print</CardTitle>
        <CardDescription>
          Upload a sliced file, then start, pause, resume or cancel it. Each
          command returns once the printer has it; read the status to see the
          result.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-4">
        <NotConnectedNote connected={connected} />
        <div className="flex flex-wrap items-end gap-3">
          <button
            type="button"
            className={secondaryButton}
            onClick={handleUpload}
            disabled={disabled}
          >
            {command.busy === 'Upload' ? 'Uploading…' : 'Upload file…'}
          </button>
          <Field label="File on the printer" className="min-w-48 flex-1">
            <input
              className={`${inputClass} font-mono`}
              value={filename}
              onChange={(event) => setFilename(event.target.value)}
              placeholder="model.bgcode"
            />
          </Field>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className={primaryButton}
            onClick={confirmStart}
            disabled={disabled || !filename.trim()}
          >
            Start
          </button>
          <button
            type="button"
            className={secondaryButton}
            onClick={() =>
              void command.run('Pause', async () => {
                await pausePrinterConsolePrint();
                return 'Pause sent.';
              })
            }
            disabled={disabled}
          >
            Pause
          </button>
          <button
            type="button"
            className={secondaryButton}
            onClick={() =>
              void command.run('Resume', async () => {
                await resumePrinterConsolePrint();
                return 'Resume sent.';
              })
            }
            disabled={disabled}
          >
            Resume
          </button>
          <button
            type="button"
            className={dangerButton}
            onClick={confirmCancel}
            disabled={disabled}
          >
            Cancel print
          </button>
        </div>
        <OutcomeText outcome={command.outcome} />
      </CardContent>
      <ConfirmDialog
        confirmation={confirmation}
        onClose={() => setConfirmation(null)}
      />
    </Card>
  );
}

function ConfirmDialog({
  confirmation,
  onClose,
}: {
  confirmation: Confirmation | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={confirmation !== null} onDismiss={onClose}>
      <DialogHeader>
        <DialogTitle>{confirmation?.title}</DialogTitle>
        <DialogDescription>{confirmation?.description}</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <button type="button" className={secondaryButton} onClick={onClose}>
          Go back
        </button>
        <button
          type="button"
          className={confirmation?.destructive ? dangerButton : primaryButton}
          onClick={() => {
            confirmation?.run();
            onClose();
          }}
        >
          {confirmation?.action}
        </button>
      </DialogFooter>
    </Dialog>
  );
}

function DetailsCard({ connected }: { connected: boolean }) {
  const command = useCommand();
  const [features, setFeatures] = useState<PrinterConsoleFeatures | null>(null);
  const [diagnostics, setDiagnostics] =
    useState<PrinterConsoleDiagnostics | null>(null);
  const disabled = !connected || command.busy !== null;

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="text-xl">Details</CardTitle>
        <CardDescription>
          What the printer supports, and everything it reports about itself,
          including its firmware and API versions.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-4">
        <NotConnectedNote connected={connected} />
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className={secondaryButton}
            onClick={() =>
              void command.run('Capabilities', async () => {
                setFeatures(await printerConsoleFeatures());
                return 'Capabilities read.';
              })
            }
            disabled={disabled}
          >
            Capabilities
          </button>
          <button
            type="button"
            className={secondaryButton}
            onClick={() =>
              void command.run('Info', async () => {
                setDiagnostics(await printerConsoleDiagnostics());
                return 'Info read.';
              })
            }
            disabled={disabled}
          >
            {command.busy === 'Info' ? 'Reading…' : 'Info'}
          </button>
        </div>
        {features && (
          <ul className="flex flex-wrap gap-2">
            <li>
              <Badge
                tone={features.pause ? BadgeTone.SUCCESS : BadgeTone.NEUTRAL}
              >
                Pause: {features.pause ? 'yes' : 'no'}
              </Badge>
            </li>
            <li>
              <Badge
                tone={features.camera ? BadgeTone.SUCCESS : BadgeTone.NEUTRAL}
              >
                Camera: {features.camera ? 'yes' : 'no'}
              </Badge>
            </li>
          </ul>
        )}
        {diagnostics && (
          <div className="grid grid-cols-1 gap-2">
            {diagnostics.diagnostics.map((each) => (
              <details
                key={each.source}
                className="rounded-md border border-border"
              >
                <summary className="cursor-pointer px-3 py-2 text-sm font-medium">
                  {each.title}{' '}
                  <span className="font-mono break-all text-muted-foreground">
                    {each.source}
                  </span>
                </summary>
                {each.error ? (
                  <p className="px-3 pb-3 text-sm text-error">{each.error}</p>
                ) : (
                  <pre
                    tabIndex={0}
                    className="max-h-80 overflow-auto px-3 pb-3 font-mono text-xs break-all whitespace-pre-wrap"
                  >
                    {each.content}
                  </pre>
                )}
              </details>
            ))}
          </div>
        )}
        <OutcomeText
          outcome={command.outcome?.tone === 'error' ? command.outcome : null}
        />
      </CardContent>
    </Card>
  );
}

function SoundsCard({ connected }: { connected: boolean }) {
  const command = useCommand();
  const disabled = !connected || command.busy !== null;

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="text-xl">Sounds</CardTitle>
        <CardDescription>
          Plays on the printer&apos;s buzzer by printing a tiny file, so the
          printer must be idle. It uses the model chosen when connecting.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-4">
        <NotConnectedNote connected={connected} />
        <div className="flex flex-wrap gap-3">
          {SOUNDS.map(({ sound, label }) => (
            <button
              key={sound}
              type="button"
              className={secondaryButton}
              onClick={() =>
                void command.run(label, async () => {
                  await playPrinterConsoleSound({ sound });
                  return `${label} sent.`;
                })
              }
              disabled={disabled}
            >
              {label}
            </button>
          ))}
        </div>
        <OutcomeText outcome={command.outcome} />
      </CardContent>
    </Card>
  );
}

function Field({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label
      className={`grid min-w-0 grid-cols-1 gap-1 text-sm font-medium ${className ?? ''}`}
    >
      {label}
      {children}
    </label>
  );
}

function OutcomeText({ outcome }: { outcome: Outcome }) {
  if (!outcome) return null;
  return (
    <p
      role={outcome.tone === 'error' ? 'alert' : 'status'}
      className={`text-sm wrap-anywhere ${outcome.tone === 'error' ? 'text-error' : 'text-success'}`}
    >
      {outcome.text}
    </p>
  );
}

/** The printer models the backend knows, its first chosen by default, with Other to type one. */
function useModelChoice() {
  const [models, setModels] = useState<string[]>([]);
  const [choice, setChoice] = useState('');
  const [otherModel, setOtherModel] = useState('');

  useEffect(() => {
    let current = true;
    printerConsoleModels()
      .then(({ printerModels }) => {
        if (!current) return;
        setModels(printerModels);
        setChoice((chosen) => chosen || (printerModels[0] ?? OTHER_MODEL));
      })
      // Without the list, typing the model still works.
      .catch(() => current && setChoice(OTHER_MODEL));
    return () => {
      current = false;
    };
  }, []);

  return {
    models,
    choice,
    setChoice,
    otherModel,
    setOtherModel,
    printerModel: choice === OTHER_MODEL ? otherModel : choice,
  };
}

function ModelField({ model }: { model: ReturnType<typeof useModelChoice> }) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-2">
      <Field label="Printer model">
        <select
          className={inputClass}
          value={model.choice}
          onChange={(event) => model.setChoice(event.target.value)}
        >
          {model.models.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
          <option value={OTHER_MODEL}>Other…</option>
        </select>
      </Field>
      {model.choice === OTHER_MODEL && (
        <Field label="Model name">
          <input
            className={`${inputClass} font-mono`}
            value={model.otherModel}
            onChange={(event) => model.setOtherModel(event.target.value)}
            placeholder="As the firmware names it"
            required
          />
        </Field>
      )}
    </div>
  );
}

function NotConnectedNote({ connected }: { connected: boolean }) {
  if (connected) return null;
  return (
    <p className="text-sm text-muted-foreground">
      Connect to a printer above to use these commands.
    </p>
  );
}
