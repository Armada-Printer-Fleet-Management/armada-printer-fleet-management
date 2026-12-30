import {
  AboutBox,
  AlertIcon,
  type AboutLegalDocument,
  BadgeTone,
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
  FileIcon,
  FitViewIcon,
  HomeIcon,
  Dropdown,
  FilterIcon,
  InboxIcon,
  LegalAgreementDialog,
  LiveStatus,
  MessagePanel,
  OrganizationLogo,
  PrinterIcon,
  Pagination,
  WarningBanner,
  QueueHeader,
  QueueHeaderSkeleton,
  QueueItem,
  QueueItemSkeleton,
  type QueueItemProps,
  type QueueTab,
  QueueTabs,
  type QueueVisibility,
  SegmentedControl,
  SettingsIcon,
  SignInControls,
  SignInDialog,
  ThemeSwitcher,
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

// More than fit on one line, with two names too long for a tab.
const queues: QueueTab[] = [
  ...[
    'General',
    'ENME 561',
    'Intro to Mechatronics Design Studio',
    'Advanced Manufacturing and Robotics Research Laboratory Projects',
    'Robotics club',
    'Solar car',
    'Makerspace',
    'Capstone',
    'Rocket team',
    'Drone club',
  ].map((name) => ({ id: name, name, accepting: true })),
  ...['Design course', 'Summer camp', 'Old projects'].map((name) => ({
    id: name,
    name,
    accepting: false,
  })),
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid grid-cols-1 gap-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="flex flex-wrap items-start gap-4">{children}</div>
    </section>
  );
}

const itemSizes = ['small', 'medium', 'large'] as const;

const items: Pick<QueueItemProps, 'name' | 'status' | 'fileMissing'>[] = [
  {
    name: 'bracket_v2.gcode',
    status: { label: 'Submitted', tone: BadgeTone.NEUTRAL },
  },
  {
    name: 'sensor_mount.gcode',
    status: { label: 'Pending approval', tone: BadgeTone.WARNING },
  },
  {
    name: 'wind_tunnel_model_left_wing_section_final_revision_07_for_testing.gcode',
    status: { label: 'Approved', tone: BadgeTone.SUCCESS },
  },
  {
    name: 'Unknown file',
    status: { label: 'Submitted', tone: BadgeTone.NEUTRAL },
    fileMissing: true,
  },
];

/**
 * Every ui-kit component in its common states, on one page, so browser tests can check what is
 * actually drawn. `dialog` opens one modal dialog over the page, since only one can be open.
 */
export function KitchenSink({ dialog }: { dialog: string | null }) {
  const [status, setStatus] = useState<'all' | 'pending' | 'approved'>('all');
  const [view, setView] = useState<View>('list');
  const [queueId, setQueueId] = useState('General');
  const [visibility, setVisibility] = useState<QueueVisibility>('all');

  return (
    <main className="grid min-h-screen grid-cols-1 gap-8 bg-background p-6 text-foreground">
      <header className="flex flex-wrap items-center gap-4">
        <OrganizationLogo />
        <h1 className="text-2xl font-semibold">ui-kit kitchen sink</h1>
        <ThemeSwitcher className="ml-auto" />
      </header>

      {/* ThemeSwitcher always names its radio group the same, so the page holds only the one in
          the header; this control shows the icon-only, vertical layout instead. */}
      <Section title="Pagination">
        {(['shown', 'skeleton'] as const).map((numbers) => (
          <Pagination
            key={numbers}
            className="w-full"
            numbers={numbers}
            page={2}
            pageSize={10}
            pageSizeOptions={[10, 20]}
            rangeStart={11}
            rangeEnd={20}
            loadedCount={20}
            hasMore
            hasPrevious
            hasNext
            onPrevious={() => {}}
            onNext={() => {}}
            onPageSizeChange={() => {}}
          />
        ))}
      </Section>

      <Section title="Live updates">
        <LiveStatus live />
        <LiveStatus live={false} />
        <WarningBanner>
          These prints may be out of date. The last update failed.
        </WarningBanner>
      </Section>

      <Section title="Dropdowns">
        <Dropdown
          label="Filter"
          icon={FilterIcon}
          options={[
            { value: 'all', label: 'All statuses' },
            { value: 'pending', label: 'Pending approval' },
            { value: 'approved', label: 'Approved' },
          ]}
          value={status}
          onValueChange={setStatus}
        />
        <Dropdown
          label="Disabled filter"
          options={[{ value: 'all', label: 'All statuses' }]}
          value="all"
          onValueChange={() => {}}
          disabled
        />
      </Section>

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
        <SegmentedControl
          label="Small view"
          name="small-view"
          options={[
            { value: 'list', label: 'List' },
            { value: 'grid', label: 'Grid' },
          ]}
          value={view}
          onValueChange={setView}
          size="small"
        />
        <SegmentedControl
          label="Disabled view"
          name="disabled-view"
          options={[
            { value: 'list', label: 'List' },
            { value: 'grid', label: 'Grid' },
          ]}
          value={view}
          onValueChange={setView}
          disabled
        />
      </Section>

      <Section title="Queue tabs">
        <QueueTabs
          className="w-full"
          queues={queues.filter(
            (queue) =>
              visibility === 'all' || queue.accepting || queue.id === queueId,
          )}
          selectedId={queueId}
          onSelect={setQueueId}
          visibility={visibility}
          onVisibilityChange={setVisibility}
          onNewQueue={() => {}}
        />
      </Section>

      <Section title="Queue tab states">
        {(['loading', 'failed', 'loaded'] as const).map((state) => (
          <QueueTabs
            key={state}
            className="w-full"
            state={state}
            queues={[]}
            selectedId={undefined}
            onSelect={() => {}}
            visibility="all"
            onVisibilityChange={() => {}}
          />
        ))}
      </Section>

      <Section title="Queue headers">
        <div className="w-full">
          <QueueHeader name="ENME 561" accepting joinCode="ENME-7Q4K" />
        </div>
        <div className="w-full">
          <QueueHeader
            name="Advanced Manufacturing and Robotics Research Laboratory Projects"
            accepting={false}
          />
        </div>
        <div className="w-full">
          <QueueHeaderSkeleton />
        </div>
      </Section>

      <Section title="Message panels">
        <div className="flex w-80 bg-card">
          <MessagePanel icon={InboxIcon} title="No prints waiting">
            New prints will appear here as users submit them.
          </MessagePanel>
        </div>
        <div className="flex w-80 bg-card">
          <MessagePanel
            tone="error"
            icon={AlertIcon}
            title="Could not load the queues"
          >
            The server could not be reached.
          </MessagePanel>
        </div>
      </Section>

      <Section title="Queue items">
        {itemSizes.map((size) => (
          <ul
            key={size}
            aria-label={`Prints, ${size}`}
            className="grid w-full grid-cols-1 gap-1.5"
          >
            {items.map((item) => (
              <li key={item.name}>
                <QueueItem
                  {...item}
                  size={size}
                  submitter="N/A"
                  weight="N/A"
                  printTime="N/A"
                  // Only the first row's actions work, to show both looks.
                  {...(item === items[0] && {
                    onMessage: () => {},
                    onDetails: () => {},
                    onCancel: () => {},
                  })}
                />
              </li>
            ))}
            <li>
              <QueueItemSkeleton size={size} />
            </li>
          </ul>
        ))}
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
