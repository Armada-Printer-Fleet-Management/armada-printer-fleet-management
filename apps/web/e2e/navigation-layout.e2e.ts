import { expect, test } from '@playwright/test';

import { croppedContent, openPage, unreachableContent } from '@armada/ui-tests';

const sizes = [
  { name: 'desktop', width: 1280, height: 800 },
  // Short, so a page with more content than fits has to scroll.
  { name: 'small laptop', width: 1024, height: 600 },
];

// Reports every page with a problem, not only the first.
const expectOnEachPage = expect.configure({ soft: true });

// The sidebar lists the main pages, so a page added to it is checked without changing this test.
test('every main navigation page shows all of its content', async ({
  page,
}) => {
  // Every page at every size, which can pass the default time limit on a busy machine.
  test.slow();
  // Layout does not depend on the theme, so one is enough.
  await openPage(page, '/', 'light');
  const links = page.getByRole('navigation').getByRole('link');
  await expect(links).not.toHaveCount(0);
  const paths = await links.evaluateAll((anchors) => [
    ...new Set(
      anchors.map(
        (anchor) => new URL((anchor as HTMLAnchorElement).href).pathname,
      ),
    ),
  ]);

  for (const size of sizes) {
    await page.setViewportSize(size);
    for (const path of paths) {
      await openPage(page, path, 'light');
      await expect(page.getByRole('main')).toBeVisible();
      const where = `${path} at ${size.name} size`;
      await expectOnEachPage
        .poll(() => croppedContent(page), `content cut off on ${where}`)
        .toEqual([]);
      await expectOnEachPage
        .poll(
          () => unreachableContent(page),
          `content nothing scrolls to on ${where}`,
        )
        .toEqual([]);
    }
  }
});
