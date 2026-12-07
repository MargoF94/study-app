<script lang="ts">
  // A PDF in the app: its pages one under another, to read and write on (Write: Apple Pencil
  // pen and highlighter), with a typed note under any page. Notes are saved with your data and
  // sync; the PDF itself isn't changed. It opens at the page you were on last time.
  import { untrack } from 'svelte';
  import Icon from '../components/Icon.svelte';
  import InkToolbar from '../components/InkToolbar.svelte';
  import PdfPage from '../components/PdfPage.svelte';
  import TopBar from '../components/TopBar.svelte';
  import { attachments } from '../lib/attachments.svelte';
  import { isPdf } from '../lib/files';
  import { openPdf, type PDFDocumentProxy } from '../lib/pdf';
  import { router } from '../lib/router.svelte';
  import { store } from '../lib/store.svelte';
  import { toasts } from '../lib/toast.svelte';
  import { ui } from '../lib/ui.svelte';
  import { loadPref, savePref } from '../lib/util';

  let { id }: { id: string } = $props();

  const file = $derived(store.filesById.get(id));
  const back = $derived(file ? (file.questionId ? `#/exam/${file.examId}/study` : `#/exam/${file.examId}`) : '#/');
  let doc = $state.raw<PDFDocumentProxy | null>(null);
  /** Each page's height for its width. */
  let shapes = $state<number[]>([]);
  let error = $state('');
  let current = $state(1);
  let pdf: File | null = null;

  // Undo starts afresh here (not undoing handwriting on a question).
  ui.clearHistory();

  $effect(() => {
    const f = untrack(() => file);
    if (!f) return;
    let alive = true;
    let opened: PDFDocumentProxy | null = null;
    void (async () => {
      try {
        if (!isPdf(f)) throw new Error('This file isn’t a PDF.');
        await attachments.load(f); // downloads it if it isn't on this device yet
        const blob = await attachments.file(f);
        if (!blob) throw new Error(navigator.onLine ? 'This PDF isn’t on this device yet. It downloads after the next sync.' : 'This PDF isn’t on this device yet. Connect to the internet to download it.');
        pdf = blob;
        opened = await openPdf(new Uint8Array(await blob.arrayBuffer()));
        const pages = await Promise.all(
          Array.from({ length: opened.numPages }, (_, i) =>
            opened!.getPage(i + 1).then((p) => {
              const v = p.getViewport({ scale: 1 });
              return v.height / v.width;
            }),
          ),
        );
        if (!alive) return void opened.loadingTask.destroy();
        doc = opened;
        shapes = pages;
        // Back to the page you were on.
        const last = loadPref<number>(`pdf-page:${f.id}`, 1);
        if (last > 1 && last <= pages.length) requestAnimationFrame(() => document.querySelector(`.pdfpage[data-page="${last}"]`)?.scrollIntoView());
      } catch (e) {
        if (alive) error = e instanceof Error ? e.message : String(e);
      }
    })();
    return () => {
      alive = false;
      void opened?.loadingTask.destroy(); // closes it and its worker
    };
  });

  // The page at the middle of the screen, remembered for next time.
  let ticking = false;
  function onscroll() {
    if (ticking || !shapes.length) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const mid = innerHeight / 2;
      for (const el of document.querySelectorAll<HTMLElement>('.pdfpage')) {
        const r = el.getBoundingClientRect();
        if (r.top <= mid && r.bottom >= mid) {
          const n = Number(el.dataset.page);
          if (n !== current) {
            current = n;
            savePref(`pdf-page:${id}`, n);
          }
          break;
        }
      }
    });
  }

  function goTo() {
    const n = Number(prompt(`Go to page (1–${shapes.length})`, String(current)));
    if (n >= 1 && n <= shapes.length) document.querySelector(`.pdfpage[data-page="${Math.round(n)}"]`)?.scrollIntoView();
  }

  function share() {
    if (!pdf) return;
    if (navigator.maxTouchPoints > 1 && navigator.canShare?.({ files: [pdf] })) {
      navigator.share({ files: [pdf], title: pdf.name }).catch(() => {});
      return;
    }
    const url = URL.createObjectURL(pdf);
    const a = document.createElement('a');
    a.href = url;
    a.download = pdf.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  async function remove() {
    if (!file || !confirm(`Delete “${file.name}” and your notes on it?`)) return;
    const examId = file.examId;
    await store.deleteAttachments([file]);
    toasts.show('PDF deleted.');
    router.go(`/exam/${examId}`);
  }
</script>

<svelte:window {onscroll} />

<TopBar {back} backLabel={file?.questionId ? 'Question' : 'Exam'} title={file?.name ?? 'PDF'} sub={shapes.length ? `Page ${current} of ${shapes.length}` : ''}>
  {#snippet actions()}
    {#if shapes.length > 1}
      <button type="button" class="btn ghost small" onclick={goTo} title="Go to a page">Go to…</button>
    {/if}
    <button type="button" class="btn ghost write" class:on={ui.writing} aria-pressed={ui.writing} disabled={!doc} onclick={() => (ui.writing = !ui.writing)} title="Write on the pages">
      <Icon name="pen" /><span class="wl">Write</span>
    </button>
    <button type="button" class="btn ghost icon" aria-label="Save or share the PDF" title="Save or share the PDF" disabled={!doc} onclick={share}><Icon name="share" /></button>
    {#if file && !file.questionId}
      <button type="button" class="btn ghost icon" aria-label="Delete the PDF" title="Delete" onclick={remove}><Icon name="trash" /></button>
    {/if}
  {/snippet}
</TopBar>

{#if ui.writing}
  <div class="toolbar-wrap"><InkToolbar /></div>
{/if}

<div class="pages">
  {#if !file}
    <div class="card empty">This PDF was deleted.</div>
  {:else if error}
    <div class="card empty">{error}</div>
  {:else if !doc}
    <p class="muted center">Opening the PDF…</p>
  {:else}
    {#each shapes as aspect, i (i)}
      <PdfPage {doc} page={i + 1} {aspect} {file} />
    {/each}
    <p class="small muted center">{ui.pencilOnly ? 'Tap Write to write with Apple Pencil; your finger still scrolls.' : 'Tap Write to write with your finger, pencil or mouse.'} Your notes are saved with your data, not in the PDF.</p>
  {/if}
</div>

<style>
  .pages {
    max-width: 1100px;
    margin: 0 auto;
    padding: 14px max(12px, env(safe-area-inset-right)) 60px max(12px, env(safe-area-inset-left));
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .center {
    text-align: center;
  }

  .toolbar-wrap {
    position: sticky;
    top: calc(57px + env(safe-area-inset-top));
    z-index: 25;
    padding: 8px 8px 0;
  }

  .write {
    padding: 0 10px;
    color: var(--accent);
    border-radius: 999px;
  }

  .write.on {
    background: var(--accent);
    color: var(--accent-contrast);
  }

  @media (max-width: 520px) {
    .wl {
      display: none;
    }
    .write {
      width: 40px;
      padding: 0;
    }
  }
</style>
