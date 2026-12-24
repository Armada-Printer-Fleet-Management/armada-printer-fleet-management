/** The kitchen sink, with an optional modal dialog, the popover or toasts over it. */
function kitchenSinkPath(dialog?: string): string {
  return dialog ? `/?dialog=${dialog}` : '/';
}

/** The kitchen sink's states: the page alone, each modal dialog over it, the popover open, and toasts. */
export const kitchenSinkStates = [
  { name: 'page', path: kitchenSinkPath() },
  { name: 'sign-in dialog', path: kitchenSinkPath('sign-in') },
  { name: 'legal dialog', path: kitchenSinkPath('legal') },
  { name: 'check failed dialog', path: kitchenSinkPath('check-failed') },
  { name: 'open popover', path: kitchenSinkPath('popover') },
  { name: 'toasts', path: kitchenSinkPath('toasts') },
] as const;
