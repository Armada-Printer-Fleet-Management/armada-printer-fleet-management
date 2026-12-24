import { act, fireEvent } from '@testing-library/react';

// jsdom has no popover API and never fires a popover's toggle event. These report opening and
// closing the way a browser does, so the role menu's lifecycle runs in tests.
function toggle(element: HTMLElement, newState: 'open' | 'closed') {
  act(() => {
    fireEvent(element, Object.assign(new Event('toggle'), { newState }));
  });
}

export function stubPopovers() {
  HTMLElement.prototype.showPopover = function (this: HTMLElement) {
    toggle(this, 'open');
  };
  HTMLElement.prototype.hidePopover = function (this: HTMLElement) {
    toggle(this, 'closed');
  };
}

export function unstubPopovers() {
  Reflect.deleteProperty(HTMLElement.prototype, 'showPopover');
  Reflect.deleteProperty(HTMLElement.prototype, 'hidePopover');
}

// What a click on the role badge does in a browser: opens the popover it targets.
export function openRoleMenu(badge: HTMLElement) {
  const menu = document.getElementById(
    badge.getAttribute('popovertarget') ?? '',
  );
  if (!menu) throw new Error('the role badge targets no popover');
  toggle(menu, 'open');
}
