import { fileURLToPath } from 'node:url';

import { expect, type Locator, type Page, test } from '@playwright/test';

import {
  colourTokenNames,
  croppedContent,
  expectWcagAA,
  nonTokenColours,
  openPage,
  pageErrors,
  themes,
  unreachableContent,
} from '@armada/ui-tests';

import { serveNoBrand } from './brand';

const SLICER = '/slicer';
const SAMPLE_PRINTS = new URL(
  '../../../packages/sample-prints/',
  import.meta.url,
);
const BENCHY = fileURLToPath(
  new URL('bundled/benchy-armada/3DBenchy.stl', SAMPLE_PRINTS),
);
const BRIDGE = fileURLToPath(
  new URL('test/bridge-obj/bridge.obj', SAMPLE_PRINTS),
);
const GCODE = fileURLToPath(
  new URL('test/voron-cube/Voron_Design_Cube_v7_MK4S.gcode', SAMPLE_PRINTS),
);
const BENCHY_INFO = '225,706 triangles';
const BRIDGE_INFO = '28 triangles';

// Two types, so the printer control is a select rather than a chip.
const PRINTER_TYPES = {
  printerTypes: [
    {
      model: 'Example Printer',
      capabilities: {
        buildVolumeXMm: 250,
        buildVolumeYMm: 210,
        buildVolumeZMm: 220,
      },
    },
    {
      model: 'Example Large Printer',
      capabilities: {
        buildVolumeXMm: 360,
        buildVolumeYMm: 360,
        buildVolumeZMm: 360,
      },
    },
  ],
};

const sizes = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'small laptop', width: 1024, height: 600 },
];

// Long enough for the Benchy, opened first, to finish reading after the bridge, opened second.
const SLOW_FILE_SETTLE_MS = 3000;
// A few wheel notches: enough to change the view visibly.
const ZOOM_IN_PX = 600;
// Finding the Benchy's edges takes a CI runner several seconds.
const EDGES_TIMEOUT_MS = 30_000;

// Reports every problem in a state, not only the first.
const expectEach = expect.configure({ soft: true });

/** Answers the printer types request, since the browser tests run without the server. */
async function mockPrinterTypes(page: Page) {
  await page.route(
    '**/api/server.v1.PrinterService/ListPrinterTypes',
    (route) => route.fulfill({ json: PRINTER_TYPES }),
  );
}

async function openSlicer(page: Page, theme: (typeof themes)[number]) {
  await mockPrinterTypes(page);
  await serveNoBrand(page);
  await openPage(page, SLICER, theme);
  await expect(page.getByRole('combobox', { name: 'Printer' })).toBeVisible();
}

/** Opens files through the page's own picker, the same input a person uses. */
async function chooseFile(
  page: Page,
  files: string | { name: string; mimeType: string; buffer: Buffer },
) {
  await page.locator('input[type="file"]').first().setInputFiles(files);
}

/** The view once it stops changing: a model is drawn a frame or two after it opens. */
async function settledView(view: Locator): Promise<Buffer> {
  // The model's edge lines arrive from a worker after the model itself.
  await expect(view).not.toHaveAttribute('aria-busy', 'true', {
    timeout: EDGES_TIMEOUT_MS,
  });
  let previous: Buffer = Buffer.alloc(0);
  let current: Buffer = Buffer.alloc(0);
  await expect
    .poll(async () => {
      previous = current;
      current = await view.screenshot();
      return current.equals(previous);
    })
    .toBe(true);
  return current;
}

function modelInfo(page: Page) {
  return page.getByText(/triangles$/);
}

async function expectPageQuality(page: Page, where: string) {
  await expectWcagAA(page);
  await expectEach
    .poll(() => croppedContent(page), `content cut off on ${where}`)
    .toEqual([]);
  await expectEach
    .poll(
      () => unreachableContent(page),
      `content nothing scrolls to on ${where}`,
    )
    .toEqual([]);
  await expectEach
    .poll(
      () => nonTokenColours(page, colourTokenNames()),
      `colours on ${where}`,
    )
    .toEqual([]);
}

test.describe('page quality', () => {
  for (const theme of themes) {
    for (const size of sizes) {
      test(`${theme} theme at ${size.name} size, empty and with a model`, async ({
        page,
      }) => {
        // Two full scans of a 3D page, which can pass the default time limit on a busy machine.
        test.slow();
        await page.setViewportSize(size);
        const errors = await pageErrors(page, () => openSlicer(page, theme));
        expect(errors, 'errors while opening the page').toEqual([]);
        await expectPageQuality(
          page,
          `the empty slicer, ${theme}, ${size.name}`,
        );

        await chooseFile(page, BENCHY);
        await expect(modelInfo(page)).toContainText(BENCHY_INFO);
        await expectPageQuality(
          page,
          `the slicer with a model, ${theme}, ${size.name}`,
        );
      });
    }

    test(`${theme} theme printer list is drawn on the theme's background`, async ({
      page,
    }) => {
      await openSlicer(page, theme);
      // A native select's open list draws on the select's own background; transparent shows white.
      await expect
        .poll(() =>
          page
            .getByRole('combobox', { name: 'Printer' })
            .evaluate((select) => getComputedStyle(select).backgroundColor),
        )
        .not.toMatch(/^transparent$|rgba\(.*,\s*0\)$/);
    });
  }
});

test.describe('opening files', () => {
  test('an STL and an OBJ each show their model', async ({ page }) => {
    await openSlicer(page, 'light');
    await chooseFile(page, BENCHY);
    await expect(modelInfo(page)).toContainText(BENCHY_INFO);
    await expect(page.getByLabel('3D view of 3DBenchy.stl')).toBeVisible();

    await chooseFile(page, BRIDGE);
    await expect(modelInfo(page)).toContainText(BRIDGE_INFO);
  });

  test('a G-code file is refused with what to open instead', async ({
    page,
  }) => {
    await openSlicer(page, 'light');
    await chooseFile(page, GCODE);
    await expect(page.getByRole('alert')).toContainText(
      'This is a G-code file',
    );
    await expect(
      page.getByRole('button', { name: 'Choose another file' }),
    ).toBeVisible();
  });

  test('a file that is not a model is refused as unreadable', async ({
    page,
  }) => {
    await openSlicer(page, 'light');
    await chooseFile(page, {
      name: 'broken.stl',
      mimeType: 'model/stl',
      buffer: Buffer.from('this is not a mesh'),
    });
    await expect(page.getByRole('alert')).toContainText(
      'not a readable STL or OBJ model',
    );
    await expect(
      page.getByRole('button', { name: 'Choose another file' }),
    ).toBeVisible();
  });

  test('a file opened while another is still loading replaces it', async ({
    page,
  }) => {
    await openSlicer(page, 'light');
    await chooseFile(page, BENCHY);
    await chooseFile(page, BRIDGE);
    await expect(modelInfo(page)).toContainText(BRIDGE_INFO);

    // Read only once the slow Benchy has had time to finish, which must not replace the bridge.
    const settled = Date.now() + SLOW_FILE_SETTLE_MS;
    await expect
      .poll(
        async () =>
          Date.now() < settled
            ? 'still settling'
            : await modelInfo(page).textContent(),
        { timeout: SLOW_FILE_SETTLE_MS * 2 },
      )
      .toContain(BRIDGE_INFO);
  });
});

test.describe('view tools', () => {
  test('cross-section needs a model, then toggles its cut height', async ({
    page,
  }) => {
    await openSlicer(page, 'light');
    const crossSection = page.getByRole('button', { name: 'Cross-section' });
    await expect(crossSection).toBeDisabled();

    await chooseFile(page, BENCHY);
    await expect(modelInfo(page)).toContainText(BENCHY_INFO);
    await crossSection.click();
    await expect(crossSection).toHaveAttribute('aria-pressed', 'true');
    await expect(
      page.getByRole('slider', { name: 'Cut height' }),
    ).toBeVisible();

    await crossSection.click();
    await expect(crossSection).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('slider', { name: 'Cut height' })).toBeHidden();
  });

  test('build volume toggles its outline', async ({ page }) => {
    await openSlicer(page, 'light');
    const buildVolume = page.getByRole('button', { name: 'Build volume' });
    await expect(buildVolume).toHaveAttribute('aria-pressed', 'true');
    await buildVolume.click();
    await expect(buildVolume).toHaveAttribute('aria-pressed', 'false');
  });

  test('fit to view returns to the view the model opened in', async ({
    page,
  }) => {
    await openSlicer(page, 'light');
    await chooseFile(page, BENCHY);
    await expect(modelInfo(page)).toContainText(BENCHY_INFO);
    const view = page.locator('canvas');
    const opened = await settledView(view);

    await view.hover();
    await page.mouse.wheel(0, -ZOOM_IN_PX);
    await expect
      .poll(async () => (await view.screenshot()).equals(opened))
      .toBe(false);

    await page.getByRole('button', { name: 'Fit to view' }).click();
    // Off the button, so its tooltip is not in the picture.
    await page.mouse.move(0, 0);
    await expect
      .poll(async () => (await view.screenshot()).equals(opened))
      .toBe(true);
  });
});
