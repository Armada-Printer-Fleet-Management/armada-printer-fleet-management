import { expect, type Locator, type Page, test } from '@playwright/test';

import { openPage } from '../src';

const LONG_NAME =
  'wind_tunnel_model_left_wing_section_final_revision_07_for_testing.gcode';
const SIZES = ['small', 'medium', 'large'] as const;

function list(page: Page, size: string): Locator {
  return page.getByRole('list', { name: `Prints, ${size}` });
}

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  if (!found) throw new Error('not drawn');
  return found;
}

test.beforeEach(async ({ page }) => {
  await openPage(page, '/', 'light');
});

for (const size of SIZES) {
  test(`a long print name is cut short in a ${size} row, with the full name on hover and focus`, async ({
    page,
  }) => {
    const name = list(page, size).getByText(LONG_NAME, { exact: true });
    const tooltip = page.getByRole('tooltip', { name: LONG_NAME });
    await expect(name).toBeVisible();
    await expect
      .poll(() =>
        name.evaluate((label) => label.scrollWidth > label.clientWidth),
      )
      .toBe(true);

    await name.hover();
    await expect(tooltip).toBeInViewport({ ratio: 1 });

    await page.mouse.move(0, 0);
    await expect(tooltip).toHaveCount(0);

    await name.focus();
    await expect(tooltip).toBeInViewport({ ratio: 1 });
  });

  test(`the status sits beside the name in a ${size} row`, async ({ page }) => {
    const row = list(page, size)
      .getByRole('listitem')
      .filter({ hasText: 'sensor_mount.gcode' });
    await expect(row).toBeVisible();

    const name = await box(row.getByText('sensor_mount.gcode'));
    const status = await box(row.getByText('Pending approval'));

    const gap = status.x - (name.x + name.width);
    expect(gap).toBeGreaterThan(0);
    expect(gap).toBeLessThan(24);
    const middles = [name, status].map(({ y, height }) => y + height / 2);
    expect(Math.abs((middles[0] ?? 0) - (middles[1] ?? 0))).toBeLessThan(3);
  });
}

test('small, medium and large rows each take more room than the last', async ({
  page,
}) => {
  const heights: number[] = [];
  for (const size of SIZES) {
    const row = list(page, size).getByRole('listitem').first();
    await expect(row).toBeVisible();
    heights.push((await box(row)).height);
  }

  const [small = 0, medium = 0, large = 0] = heights;
  expect(small).toBeGreaterThan(0);
  expect(medium).toBeGreaterThan(small);
  expect(large).toBeGreaterThan(medium);
});
