import { type JsonValue, fromJson } from '@bufbuild/protobuf';

import { BrandStylesheetSchema } from '../gen/desktop/v1/brand_stylesheet_pb';
import { waitForPywebviewIpc } from './pywebview';

declare global {
  interface PywebviewIpc {
    brand_stylesheet: {
      brand_stylesheet(): Promise<JsonValue>;
      refresh_brand_stylesheet(): Promise<JsonValue>;
    };
  }
}

/** The brand as last cached, so startup never waits on the network. */
export async function brandStylesheet() {
  const ipc = await waitForPywebviewIpc();
  const raw = await ipc.brand_stylesheet.brand_stylesheet();
  return fromJson(BrandStylesheetSchema, raw);
}

/** The brand fetched from the server now, and kept for the next start-up. */
export async function refreshBrandStylesheet() {
  const ipc = await waitForPywebviewIpc();
  const raw = await ipc.brand_stylesheet.refresh_brand_stylesheet();
  return fromJson(BrandStylesheetSchema, raw);
}
