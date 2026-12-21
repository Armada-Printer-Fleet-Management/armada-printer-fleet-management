// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  it,
  vi,
} from 'vitest';

import { BrandSetupGate } from './BrandSetupGate';

// jsdom has no showModal() or close(); these do the part the dialog relies on.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
  };
});

afterAll(() => {
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
});

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function renderGate(setup: Promise<unknown> | null) {
  render(
    <BrandSetupGate setup={setup}>
      <p>The app</p>
    </BrandSetupGate>,
  );
}

async function settle() {
  await act(async () => {
    await vi.runAllTimersAsync();
  });
}

it('says the theme is being set up on a first launch, then shows the app', async () => {
  let finish = () => {};
  renderGate(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );

  expect(screen.getByText('Configuring site themes')).toBeDefined();
  expect(screen.queryByText('The app')).toBeNull();

  finish();
  await settle();

  expect(screen.queryByText('Configuring site themes')).toBeNull();
  expect(screen.getByText('The app')).toBeDefined();
});

it('shows the app when the first fetch fails', async () => {
  renderGate(Promise.reject(new Error('server unreachable')));

  await settle();

  expect(screen.getByText('The app')).toBeDefined();
});

it('shows the app at once when a brand was cached', () => {
  renderGate(null);

  expect(screen.getByText('The app')).toBeDefined();
  expect(screen.queryByText('Configuring site themes')).toBeNull();
});
