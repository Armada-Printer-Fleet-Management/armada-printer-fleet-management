import {
  type JsonValue,
  type MessageInitShape,
  create,
  fromJson,
  toJson,
} from '@bufbuild/protobuf';
import { EmptySchema } from '@bufbuild/protobuf/wkt';
import {
  ConnectPrinterConsoleRequestSchema,
  ConnectPrinterConsoleResponseSchema,
  PlayPrinterConsoleSoundRequestSchema,
  PrinterConsoleDiagnosticsSchema,
  PrinterConsoleFeaturesSchema,
  PrinterConsoleModelsSchema,
  PrinterConsoleStatusSchema,
  PrinterConsoleUploadSchema,
  StartPrinterConsolePrintRequestSchema,
} from '../gen/desktop/v1/printer_console_pb';
import { waitForPywebviewIpc } from './pywebview';

declare global {
  interface PywebviewIpc {
    printer_console: {
      connect(request: JsonValue): Promise<JsonValue>;
      disconnect(): Promise<JsonValue>;
      status(): Promise<JsonValue>;
      features(): Promise<JsonValue>;
      diagnostics(): Promise<JsonValue>;
      upload(): Promise<JsonValue>;
      start(request: JsonValue): Promise<JsonValue>;
      pause(): Promise<JsonValue>;
      resume(): Promise<JsonValue>;
      cancel(): Promise<JsonValue>;
      play_sound(request: JsonValue): Promise<JsonValue>;
      printer_models(): Promise<JsonValue>;
    };
  }
}

export async function connectPrinterConsole(
  request: MessageInitShape<typeof ConnectPrinterConsoleRequestSchema>,
) {
  const ipc = await waitForPywebviewIpc();
  const raw = await ipc.printer_console.connect(
    toJson(
      ConnectPrinterConsoleRequestSchema,
      create(ConnectPrinterConsoleRequestSchema, request),
    ),
  );
  return fromJson(ConnectPrinterConsoleResponseSchema, raw);
}

export async function disconnectPrinterConsole() {
  const ipc = await waitForPywebviewIpc();
  return fromJson(EmptySchema, await ipc.printer_console.disconnect());
}

export async function printerConsoleStatus() {
  const ipc = await waitForPywebviewIpc();
  return fromJson(
    PrinterConsoleStatusSchema,
    await ipc.printer_console.status(),
  );
}

export async function printerConsoleFeatures() {
  const ipc = await waitForPywebviewIpc();
  return fromJson(
    PrinterConsoleFeaturesSchema,
    await ipc.printer_console.features(),
  );
}

export async function printerConsoleDiagnostics() {
  const ipc = await waitForPywebviewIpc();
  return fromJson(
    PrinterConsoleDiagnosticsSchema,
    await ipc.printer_console.diagnostics(),
  );
}

export async function uploadPrinterConsoleFile() {
  const ipc = await waitForPywebviewIpc();
  return fromJson(
    PrinterConsoleUploadSchema,
    await ipc.printer_console.upload(),
  );
}

export async function startPrinterConsolePrint(
  request: MessageInitShape<typeof StartPrinterConsolePrintRequestSchema>,
) {
  const ipc = await waitForPywebviewIpc();
  return fromJson(
    EmptySchema,
    await ipc.printer_console.start(
      toJson(
        StartPrinterConsolePrintRequestSchema,
        create(StartPrinterConsolePrintRequestSchema, request),
      ),
    ),
  );
}

export async function pausePrinterConsolePrint() {
  const ipc = await waitForPywebviewIpc();
  return fromJson(EmptySchema, await ipc.printer_console.pause());
}

export async function resumePrinterConsolePrint() {
  const ipc = await waitForPywebviewIpc();
  return fromJson(EmptySchema, await ipc.printer_console.resume());
}

export async function cancelPrinterConsolePrint() {
  const ipc = await waitForPywebviewIpc();
  return fromJson(EmptySchema, await ipc.printer_console.cancel());
}

export async function playPrinterConsoleSound(
  request: MessageInitShape<typeof PlayPrinterConsoleSoundRequestSchema>,
) {
  const ipc = await waitForPywebviewIpc();
  return fromJson(
    EmptySchema,
    await ipc.printer_console.play_sound(
      toJson(
        PlayPrinterConsoleSoundRequestSchema,
        create(PlayPrinterConsoleSoundRequestSchema, request),
      ),
    ),
  );
}

export async function printerConsoleModels() {
  const ipc = await waitForPywebviewIpc();
  return fromJson(
    PrinterConsoleModelsSchema,
    await ipc.printer_console.printer_models(),
  );
}
