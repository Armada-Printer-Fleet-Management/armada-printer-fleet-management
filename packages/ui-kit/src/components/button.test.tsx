// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

import { Button, ButtonVariant } from './button';

afterEach(cleanup);

it('submits a form only when its type is submit', async () => {
  const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
  render(
    <form onSubmit={onSubmit}>
      <Button>Plain</Button>
      <Button type="submit">Submit</Button>
    </form>,
  );

  await userEvent.click(screen.getByRole('button', { name: 'Plain' }));
  expect(onSubmit).not.toHaveBeenCalled();

  await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
  expect(onSubmit).toHaveBeenCalledOnce();
});

it('is primary unless told otherwise', () => {
  render(
    <>
      <Button>Default</Button>
      <Button variant={ButtonVariant.SECONDARY}>Secondary</Button>
    </>,
  );

  const primary = screen.getByRole('button', { name: 'Default' }).classList;
  expect(primary.contains('bg-primary')).toBe(true);
  const secondary = screen.getByRole('button', { name: 'Secondary' }).classList;
  expect(secondary.contains('bg-background')).toBe(true);
  expect(secondary.contains('bg-primary')).toBe(false);
});

it('passes native props through to the button', async () => {
  const onClick = vi.fn();
  render(
    <>
      <Button aria-describedby="why" onClick={onClick}>
        Save
      </Button>
      <Button disabled onClick={onClick}>
        Locked
      </Button>
      <p id="why">Why it is so</p>
    </>,
  );

  const save = screen.getByRole('button', { name: 'Save' });
  expect(save.getAttribute('aria-describedby')).toBe('why');
  await userEvent.click(save);
  await userEvent.click(screen.getByRole('button', { name: 'Locked' }));
  expect(onClick).toHaveBeenCalledOnce();
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: 'Locked' }).disabled,
  ).toBe(true);
});

it('matches the page’s buttons and shows a pointer only while enabled', () => {
  render(<Button>Save</Button>);

  const classes = screen.getByRole('button', { name: 'Save' }).classList;
  for (const name of [
    'rounded-lg',
    'px-4',
    'enabled:cursor-pointer',
    'disabled:cursor-not-allowed',
  ]) {
    expect(classes.contains(name)).toBe(true);
  }
});
