// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { QueueTabs } from './queue-tabs';

afterEach(cleanup);

function renderTabs() {
  render(
    <QueueTabs
      queues={[
        { id: 'general', name: 'General', accepting: true },
        { id: 'design', name: 'Design course', accepting: false },
      ]}
      selectedId="general"
      onSelect={vi.fn()}
      visibility="all"
      onVisibilityChange={vi.fn()}
    />,
  );
}

it('tells accepting queues from the rest by the shape of the icon', () => {
  renderTabs();

  // What is drawn inside each icon, which leaves out the classes that colour it.
  const [accepting, notAccepting] = screen
    .getAllByRole('tab')
    .map((tab) => tab.querySelector('svg')?.innerHTML);

  expect(accepting).toBeTruthy();
  expect(notAccepting).toBeTruthy();
  expect(accepting).not.toBe(notAccepting);
});

it('tells screen readers whether each queue accepts prints', () => {
  renderTabs();

  expect(
    screen.getByRole('tab', { name: 'General, accepting prints' }),
  ).toBeTruthy();
  expect(
    screen.getByRole('tab', { name: 'Design course, not accepting prints' }),
  ).toBeTruthy();
});

it('puts the show queues toggle before the first tab', () => {
  renderTabs();

  const toggle = screen.getByRole('group', { name: 'Show queues' });
  const [firstTab] = screen.getAllByRole('tab');
  if (!firstTab) throw new Error('no tabs');

  expect(
    toggle.compareDocumentPosition(firstTab) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
});
