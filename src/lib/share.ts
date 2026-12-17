/** On iPad and iPhone: the share sheet (Save to Files, AirDrop, Mail…). Elsewhere, or if that can't share it: a download. */
export function shareOrSave(file: File): void {
  if (navigator.maxTouchPoints > 1 && navigator.canShare?.({ files: [file] })) {
    navigator.share({ files: [file], title: file.name }).catch((e: unknown) => {
      if ((e as Error)?.name !== 'AbortError') download(file);
    });
    return;
  }
  download(file);
}

function download(file: File): void {
  // As plain bytes: a browser that opened it instead of saving it mustn't run a web page as the app.
  const url = URL.createObjectURL(new Blob([file], { type: 'application/octet-stream' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
