/** The kitchen sink, with an optional modal dialog open over it. */
function kitchenSinkPath(dialog?: string): string {
  return dialog ? `/?dialog=${dialog}` : '/';
}

/** The kitchen sink's states: the page alone, and each modal dialog over it. */
export const kitchenSinkStates = [
  { name: 'page', path: kitchenSinkPath() },
  { name: 'sign-in dialog', path: kitchenSinkPath('sign-in') },
  { name: 'legal dialog', path: kitchenSinkPath('legal') },
  { name: 'check failed dialog', path: kitchenSinkPath('check-failed') },
] as const;
