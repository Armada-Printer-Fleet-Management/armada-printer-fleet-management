// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { Popover, PopoverContent, PopoverTrigger } from './popover';

afterEach(cleanup);

// jsdom never fires a popover's toggle event, so this reports one the way a browser does.
function toggle(element: HTMLElement, newState: 'open' | 'closed') {
  act(() => {
    fireEvent(element, Object.assign(new Event('toggle'), { newState }));
  });
}

function renderPopover(
  props: {
    onOpenChange?: (open: boolean) => void;
    onToggle?: () => void;
    indicator?: boolean;
  } = {},
) {
  render(
    <Popover onOpenChange={props.onOpenChange}>
      <PopoverTrigger indicator={props.indicator}>Open</PopoverTrigger>
      <PopoverContent data-testid="content" onToggle={props.onToggle}>
        Panel
      </PopoverContent>
    </Popover>,
  );
  return {
    trigger: screen.getByRole('button', { name: 'Open' }),
    content: screen.getByTestId('content'),
  };
}

it('opens its own content, anchored to the trigger', () => {
  const { trigger, content } = renderPopover();

  expect(content.getAttribute('popover')).toBe('auto');
  expect(trigger.getAttribute('popovertarget')).toBe(content.id);
  const anchor = trigger.style.getPropertyValue('anchor-name');
  expect(anchor).toMatch(/^--popover-[a-zA-Z0-9_-]+$/);
  expect(content.style.getPropertyValue('position-anchor')).toBe(anchor);
});

it('reports opening and closing, and still calls the caller’s onToggle', () => {
  const onOpenChange = vi.fn();
  const onToggle = vi.fn();
  const { content } = renderPopover({ onOpenChange, onToggle });

  toggle(content, 'open');
  toggle(content, 'closed');

  expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
  expect(onToggle).toHaveBeenCalledTimes(2);
});

it('adds a hidden chevron only when asked for an indicator', () => {
  const { trigger } = renderPopover({ indicator: true });
  expect(trigger.querySelector('svg')?.getAttribute('aria-hidden')).toBe(
    'true',
  );
  cleanup();

  const plain = renderPopover();
  expect(plain.trigger.querySelector('svg')).toBeNull();
});

it.each([
  ['PopoverTrigger', <PopoverTrigger key="trigger">Open</PopoverTrigger>],
  ['PopoverContent', <PopoverContent key="content">Panel</PopoverContent>],
])('refuses %s outside a Popover', (part, element) => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);

  expect(() => render(element)).toThrow(`${part} must be inside a Popover`);
});

it('gives the trigger a pointer and no vertical padding, so a table row keeps its height', () => {
  const { trigger } = renderPopover();

  expect(trigger.classList.contains('cursor-pointer')).toBe(true);
  expect(
    Array.from(trigger.classList).filter((name) => /^(p|py|pt|pb)-/.test(name)),
  ).toEqual([]);
});
