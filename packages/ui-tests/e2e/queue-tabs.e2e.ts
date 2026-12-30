import { expect, type Locator, type Page, test } from '@playwright/test';

import { openPage } from '../src';

const LONG_NAME = 'Intro to Mechatronics Design Studio';
const LONGER_NAME =
  'Advanced Manufacturing and Robotics Research Laboratory Projects';

function tab(page: Page, name: string): Locator {
  return page.getByRole('tab', { name });
}

function tabBar(page: Page): Locator {
  return page.getByRole('tablist', { name: 'Queues' });
}

/** The bar with tabs in it, and not the ones beside it that are empty. */
function liveBar(page: Page): Locator {
  return page.locator('section').filter({ has: page.getByRole('tablist') });
}

/** The tooltip is on screen, and nothing around it cuts it off. */
async function expectTooltipShown(tooltip: Locator) {
  await expect(tooltip).toHaveCSS('opacity', '1');
  await expect(tooltip).toBeInViewport({ ratio: 1 });
}

// Headless Chromium hides scrollbars unless told not to, and these tests look at one.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

test.beforeEach(async ({ page }) => {
  await openPage(page, '/', 'light');
});

test('a long queue name is cut short, and no tab grows past the maximum width', async ({
  page,
}) => {
  const long = tab(page, LONG_NAME);
  const longer = tab(page, LONGER_NAME);
  await expect(long).toBeVisible();

  const cutShort = await long
    .getByText(LONG_NAME, { exact: true })
    .evaluate((label) => label.scrollWidth > label.clientWidth);
  expect(cutShort).toBe(true);

  const widths = [await long.boundingBox(), await longer.boundingBox()].map(
    (box) => Math.round(box?.width ?? 0),
  );
  expect(widths[0]).toBeGreaterThan(0);
  expect(widths[1]).toBe(widths[0]);
});

for (const [name, status] of [
  [LONG_NAME, 'accepting prints'],
  ['Design course', 'not accepting prints'],
] as const) {
  test(`hovering or focusing the ${name} tab shows its full name and status`, async ({
    page,
  }) => {
    const tooltip = page.getByText(`${name}: ${status}`, { exact: true });

    await tab(page, name).hover();
    await expectTooltipShown(tooltip);

    await page.mouse.move(0, 0);
    await expect(tooltip).not.toBeInViewport();

    // Arrow keys move along the tabs, so the focus is a keyboard's and not a click's.
    await page.getByRole('tab', { selected: true }).focus();
    await page.keyboard.press('Home');
    const position = await tab(page, name).evaluate((element) =>
      [...document.querySelectorAll('[role=tab]')].indexOf(element),
    );
    for (let step = 0; step < position; step++) {
      await page.keyboard.press('ArrowRight');
    }
    await expect(tab(page, name)).toBeFocused();
    await expectTooltipShown(tooltip);
  });
}

test('the show queues toggle explains itself on hover and keyboard focus', async ({
  page,
}) => {
  const toggle = liveBar(page).getByRole('group', { name: 'Show queues' });
  const tooltip = liveBar(page).getByText(
    'Show every queue, or only those accepting prints',
    { exact: true },
  );

  // Its tooltip opens below, so it needs room there, as it has at the top of the real page.
  await toggle.evaluate((element) =>
    element.scrollIntoView({ block: 'center' }),
  );
  await toggle.hover();
  await expect(tooltip).toBeVisible();
  await expectTooltipShown(tooltip);

  await page.mouse.move(0, 0);
  await toggle.getByRole('radio', { checked: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expectTooltipShown(tooltip);
});

test('many tabs scroll in their bar, not the page, and the keyboard reaches each one', async ({
  page,
}) => {
  const bar = tabBar(page);
  await expect(bar).toBeVisible();

  const barScrolls = await bar.evaluate(
    (element) => element.scrollWidth > element.clientWidth,
  );
  const pageScrolls = await page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );
  expect({ barScrolls, pageScrolls }).toEqual({
    barScrolls: true,
    pageScrolls: false,
  });

  await page.getByRole('tab', { selected: true }).focus();
  await page.keyboard.press('Home');
  for (const reached of await page.getByRole('tab').all()) {
    await expect(reached).toBeFocused();
    await expect(reached).toBeInViewport({ ratio: 0.99 });
    await page.keyboard.press('ArrowRight');
  }
});

test('the New queue button stays in view beside many tabs', async ({
  page,
}) => {
  await expect(
    liveBar(page).getByRole('button', { name: 'New queue' }),
  ).toBeInViewport({
    ratio: 1,
  });
});

/** Where the tab bar and the page are scrolled to. */
async function scrollPositions(page: Page) {
  const bar = await tabBar(page).evaluate((element) => element.scrollLeft);
  return { bar, page: await page.evaluate(() => window.scrollY) };
}

test('the mouse wheel moves along the tabs and leaves the page still', async ({
  page,
}) => {
  await tabBar(page).hover();
  const before = await scrollPositions(page);

  await page.mouse.wheel(0, 200);

  await expect
    .poll(() => scrollPositions(page))
    .toEqual({ bar: before.bar + 200, page: before.page });

  // Past the last tab, so the page would take over if it could.
  await page.mouse.wheel(0, 5000);
  await page.mouse.wheel(0, 5000);
  await expect
    .poll(async () => (await scrollPositions(page)).bar)
    .toBeGreaterThan(200);
  expect((await scrollPositions(page)).page).toBe(before.page);
});

test('the scrollbar shows only when the tabs do not fit, and nothing moves', async ({
  page,
}) => {
  const measure = () =>
    tabBar(page).evaluate((element: HTMLElement) => ({
      scrollbar: element.offsetHeight > element.clientHeight,
      height: element.offsetHeight,
    }));
  await expect.poll(async () => (await measure()).scrollbar).toBe(true);
  const { height } = await measure();

  // Wide enough for every tab.
  await page.setViewportSize({ width: 2800, height: 800 });

  await expect.poll(measure).toEqual({ scrollbar: false, height });
});
