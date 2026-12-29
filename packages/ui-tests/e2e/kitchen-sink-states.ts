import type { Page } from '@playwright/test';

import { openPage, type Theme } from '../src';

/** The kitchen sink, with an optional modal dialog or the popover over it. */
function kitchenSinkPath(dialog?: string): string {
  return dialog ? `/?dialog=${dialog}` : '/';
}

interface KitchenSinkState {
  name: string;
  path: string;
  /** Buttons to click, by name, once the page is open. */
  clicks?: readonly string[];
}

/** The kitchen sink's states: the page alone, each modal dialog over it, the popover open, and
 *  one toast of each tone, shown by clicking their buttons as a person would. */
export const kitchenSinkStates: readonly KitchenSinkState[] = [
  { name: 'page', path: kitchenSinkPath() },
  { name: 'sign-in dialog', path: kitchenSinkPath('sign-in') },
  { name: 'legal dialog', path: kitchenSinkPath('legal') },
  { name: 'check failed dialog', path: kitchenSinkPath('check-failed') },
  { name: 'open popover', path: kitchenSinkPath('popover') },
  {
    name: 'toasts',
    path: kitchenSinkPath(),
    clicks: [
      'Show a success message',
      'Show an information message',
      'Show an error message',
    ],
  },
];

/** Opens the page in the theme and brings it to the state. */
export async function openKitchenSinkState(
  page: Page,
  state: KitchenSinkState,
  theme: Theme,
): Promise<void> {
  await openPage(page, state.path, theme);
  for (const name of state.clicks ?? []) {
    await page.getByRole('button', { name, exact: true }).click();
  }
}
