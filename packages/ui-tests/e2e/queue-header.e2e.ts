import { expect, test } from '@playwright/test';

import { openPage } from '../src';

test('the copy button puts exactly the join code shown on the clipboard', async ({
  context,
  page,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openPage(page, '/', 'light');
  // Something else first, so an old copy of the code cannot pass for a new one.
  await page.evaluate(() => navigator.clipboard.writeText('something else'));

  await page.getByRole('button', { name: 'Copy join code' }).click();

  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe('ENME-7Q4K');
});
