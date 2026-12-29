# `packages/ui-kit/` — shared UI components

`@armada/ui-kit` contains presentational React components used by both `apps/web/` and
`apps/desktop/frontend/`. The package is source-first: Vite compiles its TypeScript directly
through the repository workspace rather than requiring a separate package build.

## Component boundaries

Components belong here when they:

- render from props and local composition;
- expose normal HTML attributes and accept a `className` override;
- use only React, the UI-kit utilities, and styling tokens; and
- work in both a browser and the desktop pywebview frontend.

Keep routes, API calls, IPC, application state, and deployment-specific configuration in the
application that owns them. The UI kit must never import from `apps/`, `plugins/`, or
`packages/api-client/`.

## Creating a component

1. Add the component under `src/components/` and follow shadcn/ui's composable component
   pattern when a component has meaningful subparts.
2. Use `React.forwardRef` for DOM-backed components and preserve the corresponding HTML
   attributes in the public props.
3. Combine caller classes with `cn()` from `src/lib/utils.ts`; do not construct Tailwind
   utility names by interpolating partial strings.
4. Use the shared semantic tokens (`bg-card`, `text-card-foreground`, `border`, and related
   variables) instead of hard-coded application colors.
5. Export the component from `src/index.ts` and keep the public API intentionally small.
6. Add or update an application example when the component introduces a new usage pattern.

Tailwind scans source as text. Variant props should map to complete, statically present class
strings so both app builds generate the required CSS. Each app stylesheet registers
`packages/ui-kit/src` with `@source` for this reason.

## Usage

```tsx
import { Card, CardContent, CardHeader, CardTitle } from "@armada/ui-kit";

<Card>
  <CardHeader>
    <CardTitle>Printer fleet</CardTitle>
  </CardHeader>
  <CardContent>Shared content</CardContent>
</Card>;
```

For a modal, control `Dialog` with state and give it an accessible name:

```tsx
import { useState } from 'react';
import { Dialog, DialogHeader, DialogTitle } from '@armada/ui-kit';

function Example() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open</button>
      <Dialog onDismiss={() => setOpen(false)} onOpenChange={setOpen} aria-labelledby="example-title">
        <DialogHeader>
          <DialogTitle id="example-title">Example</DialogTitle>
        </DialogHeader>
        <button onClick={() => setOpen(false)}>Close</button>
      </Dialog>
    </>
  );
}
```

For a small panel that opens under a button and closes on a click elsewhere or Escape, use
`Popover`. Close it from code through the content's ref:

```tsx
import { useRef } from 'react';
import { Badge, Button, Popover, PopoverContent, PopoverTrigger } from '@armada/ui-kit';

function Example() {
  const panel = useRef<HTMLDivElement>(null);
  return (
    <Popover onOpenChange={(open) => console.log(open)}>
      <PopoverTrigger indicator aria-label="Admin: change role">
        <Badge>Admin</Badge>
      </PopoverTrigger>
      <PopoverContent ref={panel} className="w-72">
        <Button onClick={() => panel.current?.hidePopover()}>Done</Button>
      </PopoverContent>
    </Popover>
  );
}
```

To confirm an action briefly, wrap the app in `ToastProvider` once and send a message from any
component. It shows in the bottom-right corner and goes away by itself:

```tsx
import { BadgeTone, Button, useToast } from '@armada/ui-kit';

function SaveButton() {
  const { toast } = useToast();
  return <Button onClick={() => toast('Saved.', { tone: BadgeTone.SUCCESS })}>Save</Button>;
}
```

For a table whose columns keep their width from page to page, and can be resized, describe them once
and give the same object to the table and its skeleton. Hold it in the component that outlives both:

```tsx
import { Table, TableBody, TableColumnHeader, TableSkeleton, useTableColumns } from '@armada/ui-kit';

// width is a share of the table; minWidth is in pixels.
const COLUMNS = [
  { id: 'name', label: 'Name', width: 40, minWidth: 120 },
  { id: 'email', label: 'Email', width: 60, minWidth: 160 },
];

function People({ rows }: { rows?: React.ReactNode }) {
  const columns = useTableColumns(COLUMNS);
  if (!rows) return <TableSkeleton columns={columns} label="Loading people" />;
  return (
    <Table aria-label="People" columns={columns}>
      <TableColumnHeader />
      <TableBody>{rows}</TableBody>
    </Table>
  );
}
```

Each application holds who is signed in with one provider built by `createSessionContext`, over
a source that reads, signs in, signs out and reports changes through the app's own I/O:

```tsx
import { createSessionContext } from '@armada/ui-kit';

export const { SessionProvider, useSession } = createSessionContext<Account>({
  read: () => accounts.current(),
  signIn: () => accounts.signIn(),
  signOut: () => accounts.signOut(),
  subscribe: (onChange) => accounts.onChange(onChange),
});
```

The applications import `@armada/ui-kit/styles.css` after Tailwind and declare the workspace
dependency as `"@armada/ui-kit": "workspace:*"`.

References: [shadcn/ui monorepos](https://ui.shadcn.com/docs/monorepo) and
[Tailwind source detection](https://tailwindcss.com/docs/detecting-classes-in-source-files).
