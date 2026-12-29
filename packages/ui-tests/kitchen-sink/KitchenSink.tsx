import {
  AboutBox,
  type AboutLegalDocument,
  Badge,
  BadgeTone,
  BuildVolumeIcon,
  Button,
  ButtonVariant,
  Callout,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  CheckFailedDialog,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  CrossSectionIcon,
  FileDropTarget,
  FileIcon,
  FitViewIcon,
  HomeIcon,
  Input,
  LegalAgreementDialog,
  OrganizationLogo,
  Popover,
  PopoverContent,
  PopoverTrigger,
  PrinterIcon,
  SegmentedControl,
  SettingsIcon,
  SignInControls,
  SignInDialog,
  ThemeSwitcher,
  Toolbar,
  ToolbarButton,
  Tooltip,
  UploadIcon,
  useToast,
} from '@armada/ui-kit';
import { type ReactNode, useCallback, useRef, useState } from 'react';

// Long enough to scroll, with an unbroken run that must wrap rather than overflow its box.
const sampleText = [
  'Example licence text for the kitchen sink.',
  'http://localhost/a-very-long-address-with-no-spaces-that-must-wrap-inside-its-box/'.repeat(
    3,
  ),
  ...Array.from({ length: 30 }, (_, line) => `Line ${line + 1} of the text.`),
].join('\n');

const legalDocuments: AboutLegalDocument[] = [
  {
    label: 'Licence',
    title: 'Example Licence',
    effectiveDate: '2026-01-01',
    text: sampleText,
  },
];

const thirdPartyLicences: AboutLegalDocument[] = [
  {
    label: 'Font licence',
    title: 'Example Font Licence',
    effectiveDate: '2026-01-01',
    text: sampleText,
  },
];

type View = 'list' | 'grid';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="flex flex-wrap items-start gap-4">{children}</div>
    </section>
  );
}

/**
 * Every ui-kit component in its common states, on one page, so browser tests can check what is
 * actually drawn. `dialog` opens one modal dialog over the page, since only one can be open, or
 * `popover` opens the popover. The toasts are shown by clicking their buttons.
 */
export function KitchenSink({ dialog }: { dialog: string | null }) {
  const [view, setView] = useState<View>('list');
  const popover = useRef<HTMLDivElement | null>(null);
  const { toast } = useToast();

  // Opens the popover as its element attaches, since showPopover() needs the element. StrictMode
  // attaches it twice, so an open popover is left as it is.
  const attachPopover = useCallback(
    (element: HTMLDivElement | null) => {
      popover.current = element;
      if (
        dialog === 'popover' &&
        element &&
        !element.matches(':popover-open')
      ) {
        element.showPopover();
      }
    },
    [dialog],
  );

  return (
    <main className="grid min-h-screen gap-8 bg-background p-6 text-foreground">
      <header className="flex flex-wrap items-center gap-4">
        <OrganizationLogo />
        <h1 className="text-2xl font-semibold">ui-kit kitchen sink</h1>
        <ThemeSwitcher className="ml-auto" />
      </header>

      {/* ThemeSwitcher always names its radio group the same, so the page holds only the one in
          the header; this control shows the icon-only, vertical layout instead. */}
      <Section title="Segmented control">
        <SegmentedControl
          label="View"
          name="view"
          options={[
            { value: 'list', label: 'List', icon: HomeIcon },
            { value: 'grid', label: 'Grid', icon: PrinterIcon },
          ]}
          value={view}
          onValueChange={setView}
        />
        <SegmentedControl
          label="Compact view"
          name="compact-view"
          options={[
            { value: 'list', label: 'List', icon: HomeIcon },
            { value: 'grid', label: 'Grid', icon: PrinterIcon },
          ]}
          value={view}
          onValueChange={setView}
          iconOnly
          orientation="vertical"
        />
      </Section>

      <Section title="Tooltip">
        <Tooltip label="Settings">
          <button
            type="button"
            aria-label="Settings"
            className="rounded-md p-2 text-muted-foreground hover:bg-secondary-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <SettingsIcon className="size-5" />
          </button>
        </Tooltip>
        <Tooltip label="Above" side="top">
          <button
            type="button"
            aria-label="Tooltip above"
            className="rounded-md p-2 text-muted-foreground hover:bg-secondary-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <HomeIcon className="size-5" />
          </button>
        </Tooltip>
        <Tooltip label="Below" side="bottom">
          <button
            type="button"
            aria-label="Tooltip below"
            className="rounded-md p-2 text-muted-foreground hover:bg-secondary-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <PrinterIcon className="size-5" />
          </button>
        </Tooltip>
      </Section>

      {/* A plain action, a toggle on and off, and a disabled button. */}
      <Section title="Toolbar">
        <Toolbar label="View tools">
          <ToolbarButton label="Fit to view" icon={FitViewIcon} />
          <ToolbarButton
            label="Cross-section"
            icon={CrossSectionIcon}
            pressed
          />
          <ToolbarButton
            label="Build volume"
            icon={BuildVolumeIcon}
            pressed={false}
          />
          <ToolbarButton label="Upload" icon={UploadIcon} disabled />
        </Toolbar>
      </Section>

      <Section title="Buttons">
        <Button>Save</Button>
        <Button variant={ButtonVariant.SECONDARY}>Cancel</Button>
        <Button disabled>Saving…</Button>
        <Button variant={ButtonVariant.SECONDARY} disabled>
          Cancel
        </Button>
      </Section>

      <Section title="Inputs">
        <Input className="w-60" aria-label="Name" defaultValue="Example" />
        <Input className="w-60" aria-label="Access ends" type="date" />
        <Input
          className="w-60"
          aria-label="Disabled field"
          defaultValue="Disabled"
          disabled
        />
      </Section>

      <Section title="Callouts">
        {Object.values(BadgeTone).map((tone) => (
          <Callout key={tone} tone={tone} className="w-60">
            A {tone} notice that wraps onto a second line.
          </Callout>
        ))}
      </Section>

      {/* The browser tests click each of these, so every tone is drawn at once. The error is long,
          so it must wrap. */}
      <Section title="Toast">
        <Button
          variant={ButtonVariant.SECONDARY}
          onClick={() =>
            toast('The role was saved.', { tone: BadgeTone.SUCCESS })
          }
        >
          Show a success message
        </Button>
        <Button
          variant={ButtonVariant.SECONDARY}
          onClick={() =>
            toast('A newer version is available.', { tone: BadgeTone.INFO })
          }
        >
          Show an information message
        </Button>
        <Button
          variant={ButtonVariant.SECONDARY}
          onClick={() =>
            toast(
              'The printer could not be reached. Check it is on and try again.',
              { tone: BadgeTone.ERROR },
            )
          }
        >
          Show an error message
        </Button>
      </Section>

      {/* ?dialog=popover opens it, with a line too long to fit that must wrap. */}
      <Section title="Popover">
        <Popover>
          <PopoverTrigger indicator aria-label="Admin: change role">
            <Badge tone={BadgeTone.INFO}>Admin</Badge>
          </PopoverTrigger>
          <PopoverContent ref={attachPopover} className="w-72">
            <div className="flex flex-col gap-3">
              <p className="font-medium">Popover title</p>
              <p className="text-muted-foreground">
                A longer line of text that is too wide for the panel and must
                wrap rather than scroll sideways.
              </p>
              <div className="flex justify-end gap-2">
                <Button
                  variant={ButtonVariant.SECONDARY}
                  onClick={() => popover.current?.hidePopover()}
                >
                  Cancel
                </Button>
                <Button>Save</Button>
              </div>
            </div>
          </PopoverContent>
        </Popover>
      </Section>

      {/* Its overlay shows only while files are dragged over it. */}
      <Section title="File drop target">
        <FileDropTarget
          className="w-80 rounded-lg border border-border bg-card p-6 text-card-foreground"
          message="Drop a model to open it"
          onFiles={() => {}}
        >
          <p className="flex items-center gap-2">
            <FileIcon className="size-4" />
            Drop a file here
          </p>
        </FileDropTarget>
      </Section>

      <Section title="Cards">
        <Card className="w-80">
          <CardHeader>
            <CardTitle>Card title</CardTitle>
            <CardDescription>A short description of the card.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm">Card content in the body text colour.</p>
          </CardContent>
          <CardFooter>
            <p className="text-sm text-muted-foreground">Footer</p>
          </CardFooter>
        </Card>
        <div className="grid w-80 gap-2">
          <Collapsible>
            <CollapsibleTrigger>Closed section</CollapsibleTrigger>
            <CollapsibleContent>Hidden until opened.</CollapsibleContent>
          </Collapsible>
          <Collapsible open>
            <CollapsibleTrigger>Open section</CollapsibleTrigger>
            <CollapsibleContent>
              <p className="text-sm">Shown while open.</p>
            </CollapsibleContent>
          </Collapsible>
        </div>
      </Section>

      <Section title="Sign in">
        <SignInControls className="w-72" status="idle" onSignIn={() => {}} />
        <SignInControls
          className="w-72"
          status="waiting"
          waitingHint="Finish signing in in the other window."
          onSignIn={() => {}}
          onRestart={() => {}}
        />
        <SignInControls
          className="w-72"
          status="error"
          error="The sign-in server could not be reached."
          onSignIn={() => {}}
        />
      </Section>

      <Section title="About box">
        <AboutBox
          organization={{
            title: 'Example Organization',
            description: 'An example organization for the kitchen sink.',
            repositoryUrl: 'http://localhost/repository',
          }}
          legalDocuments={legalDocuments}
          thirdPartyLicences={thirdPartyLicences}
          version={{ major: 1, minor: 2, maintenance: 3, postfix: 'rc.1' }}
        />
      </Section>

      <SignInDialog
        open={dialog === 'sign-in'}
        description="Sign in to send a print."
        status="idle"
        onSignIn={() => {}}
        onDismiss={() => {}}
      />
      {dialog === 'check-failed' && (
        <CheckFailedDialog
          title="Could not check the agreements"
          description="Example Organization needs this before it opens."
          onRetry={() => {}}
        >
          Something went wrong. Try again in a moment.
        </CheckFailedDialog>
      )}
      {dialog === 'legal' && (
        <LegalAgreementDialog
          applicationTitle="Example Organization"
          documents={legalDocuments}
          notices={thirdPartyLicences}
          onAcceptAll={() => {}}
        />
      )}
    </main>
  );
}
