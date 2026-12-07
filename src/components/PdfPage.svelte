<script lang="ts">
  // One page of a PDF: drawn when it's on (or near) the screen and let go when it's far away,
  // with your handwriting over it (in page units, so it stays put on every screen) and an
  // optional typed note under it.
  import { untrack } from 'svelte';
  import { autosize } from '../lib/autosize';
  import type { PDFDocumentProxy } from '../lib/pdf';
  import { store } from '../lib/store.svelte';
  import { PDF_PAGE_WIDTH, type Attachment, type Stroke } from '../lib/types';
  import { ui } from '../lib/ui.svelte';
  import { debounce } from '../lib/util';
  import Icon from './Icon.svelte';
  import InkLayer from './InkLayer.svelte';

  let { doc, page, aspect, file }: { doc: PDFDocumentProxy; page: number; aspect: number; file: Attachment } = $props();

  let box = $state<HTMLDivElement>();
  let canvas = $state<HTMLCanvasElement>();
  /** On screen width, in CSS pixels. */
  let width = $state(0);
  let near = $state(false);
  let failed = $state(false);
  /** The width in pixels the page is drawn at (0: not drawn). */
  let drawn = 0;

  const height = $derived(Math.round(PDF_PAGE_WIDTH * aspect));
  const scale = $derived(width / PDF_PAGE_WIDTH);
  const note = $derived(store.pdfNotesByFile.get(file.id)?.get(page));
  const strokes = $derived(note?.strokes ?? []);

  $effect(() => {
    if (!box) return;
    const io = new IntersectionObserver(([e]) => (near = e.isIntersecting), { rootMargin: '150% 0px' });
    io.observe(box);
    return () => io.disconnect();
  });

  $effect(() => {
    const c = canvas;
    if (!c) return;
    if (!near || !width) {
      // Far away: let go of the picture (an iPad has little memory for big pictures).
      if (drawn) {
        c.width = 0;
        c.height = 0;
        delete c.dataset.drawn;
        drawn = 0;
      }
      return;
    }
    const px = Math.round(width * Math.min(window.devicePixelRatio || 1, 2.5));
    if (px === drawn) return;
    let task: { cancel(): void; promise: Promise<void> } | null = null;
    let stop = false;
    void (async () => {
      try {
        const p = await doc.getPage(page);
        if (stop) return;
        const viewport = p.getViewport({ scale: px / p.getViewport({ scale: 1 }).width });
        // Drawn off screen, then swapped in: no blank page while it's redrawn.
        const off = document.createElement('canvas');
        off.width = Math.round(viewport.width);
        off.height = Math.round(viewport.height);
        task = p.render({ canvas: off, viewport });
        await task.promise;
        if (stop) return;
        c.width = off.width;
        c.height = off.height;
        c.getContext('2d')?.drawImage(off, 0, 0);
        off.width = 0;
        off.height = 0;
        drawn = px;
        c.dataset.drawn = String(px);
        failed = false;
      } catch (e) {
        if (!stop && (e as { name?: string })?.name !== 'RenderingCancelledException') failed = true;
      }
    })();
    return () => {
      stop = true;
      task?.cancel();
    };
  });

  function saveInk(next: Stroke[]) {
    void store.savePdfNote(file, page, { strokes: next });
  }

  // The typed note.
  let text = $state(untrack(() => note?.text ?? ''));
  let editing = $state(false);
  const showNote = $derived(editing || !!text.trim());
  const saveSoon = debounce((t: string) => void store.savePdfNote(file, page, { text: t }), 600);

  function focusNote(el: HTMLTextAreaElement) {
    if (editing && !text) el.focus();
  }
</script>

<div class="pdfpage" bind:this={box} data-page={page}>
  <div class="sheet" bind:clientWidth={width} style:aspect-ratio="1 / {aspect}">
    <canvas bind:this={canvas} width="0" height="0" aria-label="Page {page}"></canvas>
    {#if failed}<p class="fail">This page couldn’t be shown.</p>{/if}
    <div class="inkbox" style:width="{PDF_PAGE_WIDTH}px" style:height="{height}px" style:transform="scale({scale})">
      <InkLayer {strokes} active={ui.writing} onchange={saveInk} label="Your handwriting on page {page}" width={PDF_PAGE_WIDTH} />
    </div>
  </div>
  <div class="pfoot">
    <span class="pno">Page {page}</span>
    {#if !showNote}
      <button type="button" class="btn ghost small" onclick={() => (editing = true)}><Icon name="note" size={16} /> Add a note</button>
    {/if}
  </div>
  {#if showNote}
    <textarea
      class="pnote"
      rows="2"
      bind:value={text}
      use:autosize={null}
      use:focusNote
      placeholder="Your note on page {page}"
      aria-label="Your note on page {page}"
      oninput={() => saveSoon(text)}
      onblur={() => {
        editing = false;
        void store.savePdfNote(file, page, { text });
      }}
    ></textarea>
  {/if}
</div>

<style>
  .pdfpage {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  /* Paper is white whatever the app's colours: PDFs are made for it. */
  .sheet {
    position: relative;
    width: 100%;
    overflow: hidden;
    background: #fff;
    border-radius: 4px;
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.18), 0 4px 14px rgb(0 0 0 / 0.08);
  }

  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .inkbox {
    position: absolute;
    top: 0;
    left: 0;
    transform-origin: top left;
  }

  .fail {
    position: absolute;
    inset: 0;
    margin: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #6b6b6b;
  }

  .pfoot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 34px;
  }

  .pno {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--text-2);
  }

  .pnote {
    min-height: 0;
    font-family: var(--read-body);
    background: color-mix(in srgb, #f2c14e 14%, var(--surface));
    border-color: color-mix(in srgb, #f2c14e 55%, var(--border));
  }
</style>
