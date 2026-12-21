// @vitest-environment jsdom

import { afterEach, expect, it } from 'vitest';

import { applyBrandAtStartup } from './brand-stylesheet';

const CACHED = ':root { --brand-primary: light-dark(#111111, #111111); }';
const LATEST = ':root { --brand-primary: light-dark(#222222, #222222); }';

function brandStyles() {
  return [...document.head.querySelectorAll('style')].map(
    (style) => style.textContent,
  );
}

afterEach(() => {
  document.head.replaceChildren();
});

it('draws the cached brand before the server answers, then the newer one', async () => {
  let answer: (css: string) => void = () => {};
  const latest = new Promise<string>((resolve) => {
    answer = resolve;
  });

  const started = applyBrandAtStartup(CACHED, latest);
  expect(brandStyles()).toEqual([CACHED]);

  answer(LATEST);
  await started;
  expect(brandStyles()).toEqual([LATEST]);
});

it('keeps the cached brand when the server sends the same one', async () => {
  await applyBrandAtStartup(CACHED, Promise.resolve(CACHED));

  expect(brandStyles()).toEqual([CACHED]);
});
