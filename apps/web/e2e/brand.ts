import type { Page } from '@playwright/test';

const BRAND_STYLESHEET = '**/api/brand.css';

/**
 * Answers the brand stylesheet as the server does when no brand is set, since the browser tests
 * run without the server. Without it the stylesheet fails to load on every page.
 */
export async function serveNoBrand(page: Page) {
  await page.route(BRAND_STYLESHEET, (route) =>
    route.fulfill({ contentType: 'text/css', body: '' }),
  );
}
