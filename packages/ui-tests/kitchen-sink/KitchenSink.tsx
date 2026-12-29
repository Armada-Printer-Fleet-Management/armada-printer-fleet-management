import {
  AboutBox,
  type AboutLegalDocument,
  BuildVolumeIcon,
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
  EyeIcon,
  FileIcon,
  FitViewIcon,
  HomeIcon,
  LegalAgreementDialog,
  OrganizationLogo,
  PrinterIcon,
  RangeSlider,
  SegmentedControl,
  SettingsIcon,
  SignInControls,
  SignInDialog,
  Slider,
  StatTile,
  ThemeSwitcher,
  Popover,
  Toolbar,
  ToolbarButton,
  Tooltip,
  UploadIcon,
} from '@armada/ui-kit';
import { type ReactNode, useState } from 'react';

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
 * actually drawn. `dialog` opens one modal dialog over the page, since only one can be open.
 */
export function KitchenSink({ dialog }: { dialog: string | null }) {
  const [view, setView] = useState<View>('list');
  const [volume, setVolume] = useState(6);
  const [layers, setLayers] = useState<[number, number]>([5, 40]);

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

      <Section title="Slider">
        <div className="w-64">
          <Slider
            label="Volume"
            min={0}
            max={10}
            value={volume}
            onValueChange={setVolume}
          />
        </div>
        <div className="w-64">
          <Slider
            label="Disabled volume"
            min={0}
            max={10}
            value={4}
            onValueChange={() => undefined}
            disabled
          />
        </div>
        <div className="h-48">
          <RangeSlider
            lowLabel="Lowest layer"
            highLabel="Highest layer"
            min={1}
            max={50}
            value={layers}
            onValueChange={setLayers}
            orientation="vertical"
          />
        </div>
      </Section>

      <Section title="Stat tile">
        <dl className="grid w-80 grid-cols-2 gap-2">
          <StatTile tone="accent" label="Print time" value="2 h 03 m" />
          <StatTile tone="accent" label="Filament" value="13 g" />
          <StatTile label="Height" value="80.0 mm" />
          <StatTile label="Layer time" value="22 s" />
        </dl>
      </Section>

      <Section title="Popover">
        <Popover
          label="Display options"
          trigger={(triggerProps) => (
            <ToolbarButton
              {...triggerProps}
              label="Display options"
              icon={EyeIcon}
              tooltipSide="right"
            />
          )}
        >
          <p className="p-2 text-sm text-foreground">Panel content</p>
        </Popover>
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
