<script lang="ts">
  // The exam's PDFs: add them (on iPad from Files, iCloud Drive or Google Drive), open one to
  // read it and write on it.
  import { attachments } from '../lib/attachments.svelte';
  import { formatBytes, isPdf, MAX_FILE_BYTES } from '../lib/files';
  import { store } from '../lib/store.svelte';
  import { toasts } from '../lib/toast.svelte';
  import { plural } from '../lib/util';
  import Icon from './Icon.svelte';

  let { examId }: { examId: string } = $props();

  const docs = $derived(store.docsOf(examId));
  let adding = $state(false);

  /** Pages with your handwriting or a typed note. */
  const notedPages = (id: string) => [...(store.pdfNotesByFile.get(id)?.values() ?? [])].filter((n) => n.strokes.length || n.text?.trim()).length;

  async function picked(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const list = [...(input.files ?? [])];
    input.value = '';
    const pdfs = list.filter((f) => isPdf({ type: f.type, name: f.name }));
    if (pdfs.length < list.length) toasts.show('Only PDFs can be added here. Attach other files to a question.', 'error', 5000);
    if (!pdfs.length) return;
    adding = true;
    try {
      const { added, problems } = await attachments.add({ examId }, pdfs);
      for (const p of problems) toasts.show(p, 'error', 6000);
      if (added) toasts.show(added === 1 ? 'PDF added.' : `${added} PDFs added.`);
    } finally {
      adding = false;
    }
  }
</script>

<section class="card docs" aria-label="PDFs">
  <div class="head">
    <h2 class="m0">PDFs</h2>
    <label class="btn small add">
      <Icon name="plus" size={17} /> Add PDF
      <input class="visually-hidden" type="file" accept="application/pdf,.pdf" multiple onchange={picked} />
    </label>
  </div>
  {#each docs as d (d.id)}
    {@const noted = notedPages(d.id)}
    <a class="drow" href="#/doc/{d.id}">
      <span class="badge" aria-hidden="true">PDF</span>
      <span class="text">
        <span class="name">{d.name}</span>
        <span class="meta">{formatBytes(d.size)}{noted ? ` · your notes on ${plural(noted, 'page')}` : ''}</span>
      </span>
      <Icon name="next" size={18} />
    </a>
  {:else}
    <p class="small muted pad m0">
      {adding ? 'Adding…' : `Add PDFs, like the exam guide or your study notes (up to ${formatBytes(MAX_FILE_BYTES)} each), to read them here and write on them with Apple Pencil. On iPad, Add PDF can also pick from Google Drive (Browse → Google Drive).`}
    </p>
  {/each}
</section>

<style>
  .docs {
    padding: 0 0 6px;
    overflow: hidden;
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 12px 12px 8px 16px;
  }

  .add:focus-within {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .pad {
    padding: 0 16px 10px;
  }

  .drow {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 14px 8px 16px;
    color: var(--text);
    text-decoration: none;
  }

  .drow:hover .name {
    text-decoration: underline;
  }

  .drow > :global(svg) {
    color: var(--text-2);
  }

  .badge {
    flex: none;
    width: 40px;
    height: 40px;
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    font-weight: 800;
    color: #fff;
    background: #a8323a;
  }

  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  .name {
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .meta {
    font-size: 0.8rem;
    color: var(--text-2);
  }
</style>
