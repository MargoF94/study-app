<script lang="ts">
  // The exam's PDFs and HTML pages: add them (on iPad from Files, iCloud Drive or Google Drive).
  // Open a PDF to read it and write on it; an HTML page (a study guide, a quiz…) to use it here.
  import { attachments } from '../lib/attachments.svelte';
  import { formatBytes, isHtml, isPdf, MAX_FILE_BYTES } from '../lib/files';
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
    const ok = list.filter((f) => isPdf({ type: f.type, name: f.name }) || isHtml({ type: f.type, name: f.name }));
    if (ok.length < list.length) toasts.show('Only PDFs and HTML pages can be added here. Attach other files to a question.', 'error', 5000);
    if (!ok.length) return;
    const pages = ok.filter((f) => !isPdf({ type: f.type, name: f.name })).length;
    adding = true;
    try {
      const { added, problems } = await attachments.add({ examId }, ok);
      for (const p of problems) toasts.show(p, 'error', 6000);
      if (added) toasts.show(added > 1 ? `${added} files added.` : pages ? 'Page added.' : 'PDF added.');
    } finally {
      adding = false;
    }
  }
</script>

<section class="card docs" aria-label="PDFs and HTML pages">
  <div class="head">
    <h2 class="m0">PDFs and HTML pages</h2>
    <label class="btn small add" title="Add a PDF or an HTML page">
      <Icon name="plus" size={17} /> Add
      <input class="visually-hidden" type="file" accept="application/pdf,.pdf,text/html,.html,.htm" multiple onchange={picked} aria-label="Add a PDF or an HTML page" />
    </label>
  </div>
  {#each docs as d (d.id)}
    {@const page = isHtml(d)}
    {@const noted = page ? 0 : notedPages(d.id)}
    <a class="drow" href="#/doc/{d.id}">
      <span class="badge" class:page aria-hidden="true">{page ? 'HTML' : 'PDF'}</span>
      <span class="text">
        <span class="name">{d.title || d.name}</span>
        <span class="meta">{page ? 'HTML page · ' : ''}{formatBytes(d.size)}{noted ? ` · your notes on ${plural(noted, 'page')}` : ''}</span>
      </span>
      <Icon name="next" size={18} />
    </a>
  {:else}
    <p class="small muted pad m0">
      {adding
        ? 'Adding…'
        : `Add PDFs, like the exam guide or your study notes, to read them here and write on them with Apple Pencil. Or add HTML pages, like a study guide or quiz made with Claude, to use them here. Up to ${formatBytes(MAX_FILE_BYTES)} each. On iPad, Add can also pick from Google Drive (Browse → Google Drive).`}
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

  .badge.page {
    background: #2f5fa8;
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
