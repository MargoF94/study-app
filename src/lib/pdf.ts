// Reading PDFs with PDF.js. It's loaded only when a PDF is opened, and works offline once loaded.
// The "legacy" build also runs on older iPads.
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

export type { PDFDocumentProxy };

let lib: Promise<typeof import('pdfjs-dist/legacy/build/pdf.mjs')> | null = null;

function pdfjs() {
  lib ??= import('pdfjs-dist/legacy/build/pdf.mjs').then((m) => {
    m.GlobalWorkerOptions.workerSrc = workerUrl;
    return m;
  });
  return lib;
}

/** Opens a PDF from its bytes. Fails with a readable message for damaged or locked files. */
export async function openPdf(data: Uint8Array): Promise<PDFDocumentProxy> {
  const m = await pdfjs();
  // Fonts, Japanese character maps and image decoders, copied next to the app by the build.
  const base = new URL('pdfjs/', document.baseURI).href;
  try {
    return await m.getDocument({
      data,
      cMapUrl: `${base}cmaps/`,
      cMapPacked: true,
      standardFontDataUrl: `${base}standard_fonts/`,
      wasmUrl: `${base}wasm/`,
      iccUrl: `${base}iccs/`,
      enableXfa: false,
    }).promise;
  } catch (e) {
    const name = (e as { name?: string })?.name;
    if (name === 'PasswordException') throw new Error('This PDF is locked with a password, so it can’t be shown here.');
    if (name === 'InvalidPDFException') throw new Error('This file is damaged or isn’t a PDF.');
    throw e instanceof Error ? e : new Error(String(e));
  }
}
