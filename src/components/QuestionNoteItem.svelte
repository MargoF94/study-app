<script lang="ts">
  // One question in the exam's list of question notes: the question (shortened), your typed note
  // (change it here), your handwritten memo, your highlights, writing on the question and files.
  import { flushSync, onDestroy, untrack } from 'svelte';
  import { attachments } from '../lib/attachments.svelte';
  import { badgeOf, isImage, kindOf } from '../lib/files';
  import { excerpts, type QuestionNotes } from '../lib/qnotes';
  import { store } from '../lib/store.svelte';
  import { PAGE_WIDTH, type Question } from '../lib/types';
  import { ui } from '../lib/ui.svelte';
  import { debounce } from '../lib/util';
  import FileViewer from './FileViewer.svelte';
  import Icon from './Icon.svelte';
  import InkPreview from './InkPreview.svelte';
  import MarkdownNote from './MarkdownNote.svelte';

  let {
    question: q,
    notes: n,
    onopen,
    onediting,
  }: {
    question: Question;
    notes: QuestionNotes;
    /** Go to the question (in Notes mode). */
    onopen: () => void;
    /** Typing in the note started or stopped: the list keeps the question while you type. */
    onediting: (on: boolean) => void;
  } = $props();

  const name = $derived(q.qid ? `Q${q.qid}` : 'Question');

  // ---- the typed note ----
  let text = $state(untrack(() => n.text));
  let editing = $state(false);
  let adding = $state(false);
  const showNote = $derived(!!text.trim() || editing || adding);

  // A newer note (from another device) shows here, unless you're typing in it.
  $effect.pre(() => {
    const t = n.text;
    if (!untrack(() => editing)) text = t;
  });

  const saveSoon = debounce((t: string) => void store.saveNote(q, t), 800);
  function saveNow() {
    saveSoon.flush();
    void store.saveNote(q, text);
  }
  onDestroy(() => saveSoon.flush());

  function add() {
    // Shown and focused within the tap, so the iPad keyboard comes up.
    flushSync(() => (adding = true));
  }

  // ---- the question, shortened ----
  let expanded = $state(false);
  let long = $state(false);
  function clamped(el: HTMLElement) {
    const check = () => {
      if (!expanded) long = el.scrollHeight > el.clientHeight + 1;
    };
    check();
    const watch = new ResizeObserver(check);
    watch.observe(el);
    return { destroy: () => watch.disconnect() };
  }

  // ---- highlights and files ----
  const marks = $derived(excerpts(q, n.ranges));
  const pictures = $derived(n.files.filter((f) => isImage(f.type)));
  const others = $derived(n.files.filter((f) => !isImage(f.type)));
  let viewing = $state<string | null>(null);
  let broken = $state<Record<string, boolean>>({});

  // Pictures load once they're nearly on screen.
  let seen = $state(false);
  function nearScreen(el: HTMLElement) {
    const watch = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        seen = true;
        watch.disconnect();
      },
      { rootMargin: '600px 0px' },
    );
    watch.observe(el);
    return { destroy: () => watch.disconnect() };
  }
  $effect(() => {
    if (seen) for (const f of pictures) void attachments.load(f);
  });
</script>

<article class="card qn" data-q={q.id} aria-label={name}>
  <div class="qhead">
    <span class="num">{name}</span>
    <span class="topic">{q.topic}</span>
    {#if !showNote}
      <button type="button" class="btn ghost small addnote" onclick={add} aria-label="Add a note on {name}" title="Add a typed note"><Icon name="plus" size={16} /> Note</button>
    {/if}
    <button type="button" class="btn small open" onclick={onopen} aria-label="Open {name}" title="Go to this question">Open <Icon name="next" size={16} /></button>
  </div>

  <p class="qtext m0" class:clamp={!expanded} use:clamped>{q.text}</p>
  {#if long}
    <button type="button" class="more" aria-expanded={expanded} onclick={() => (expanded = !expanded)}>{expanded ? 'Show less' : 'Show the whole question'}</button>
  {/if}

  {#if showNote}
    <MarkdownNote
      bind:value={text}
      label="Your note on {name}"
      placeholder="Type a note for this question"
      focus={adding}
      deps={[ui.textScale, store.settings.font]}
      oninput={(t) => saveSoon(t)}
      onfocus={() => {
        editing = true;
        onediting(true);
      }}
      onblur={() => {
        editing = false;
        adding = false;
        saveNow();
        onediting(false);
      }}
      onchange={() => saveNow()}
    />
  {/if}

  {#if n.memo}
    <button type="button" class="memo" onclick={onopen} aria-label="Handwritten memo on {name}. Open the question to change it." title="Open the question to change it">
      <InkPreview strokes={n.memo.strokes} width={n.memo.width ?? PAGE_WIDTH} label="Handwritten memo" />
    </button>
  {/if}

  {#if marks.length}
    <div class="hls">
      <span class="lbl"><Icon name="highlight" size={15} /> Highlights</span>
      <ul>
        {#each marks as m, i (i)}
          <li><span class="where">{m.where}</span> <span class="ex">{m.before}<mark>{m.text}</mark>{m.after}</span></li>
        {/each}
      </ul>
    </div>
  {/if}

  {#if n.written}
    <button type="button" class="written" onclick={onopen}><Icon name="pen" size={15} /> Writing on the question <span class="muted">· open to see it</span></button>
  {/if}

  {#if n.files.length}
    <div class="files" use:nearScreen>
      {#each pictures as f (f.id)}
        <button type="button" class="thumb" onclick={() => (viewing = f.id)} aria-label="Open {f.name}" title={f.name}>
          {#if attachments.urls[f.id] && !broken[f.id]}
            <img src={attachments.urls[f.id]} alt="" loading="lazy" decoding="async" onerror={() => (broken = { ...broken, [f.id]: true })} />
          {:else}
            <Icon name="image" size={20} />
          {/if}
        </button>
      {/each}
      {#each others as f (f.id)}
        <button type="button" class="fchip" onclick={() => (viewing = f.id)} title={f.name}>
          <span class="badge k-{kindOf(f.name, f.type)}" aria-hidden="true">{badgeOf(f.name, f.type)}</span>
          <span class="fname">{f.name}</span>
        </button>
      {/each}
    </div>
  {/if}
</article>

{#if viewing}
  <FileViewer list={n.files} start={viewing} onclose={() => (viewing = null)} />
{/if}

<style>
  .qn {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 14px 14px;
    /* Coming back from a question: its card lands just under the top bar. */
    scroll-margin-top: calc(57px + env(safe-area-inset-top) + 12px);
  }

  .qhead {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .num {
    font-weight: 700;
    flex: none;
  }

  .topic {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text-2);
    font-size: 0.85rem;
  }

  .open,
  .addnote {
    flex: none;
    padding-right: 0.4em;
  }

  .addnote {
    padding-left: 0.5em;
    color: var(--accent);
  }

  .qtext {
    font-family: var(--read-q);
    font-size: calc(0.95rem * var(--read-scale));
    line-height: 1.45;
    color: var(--text-2);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .qtext.clamp {
    display: -webkit-box;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .more {
    align-self: flex-start;
    margin-top: -6px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent);
    font-size: 0.85rem;
    font-weight: 600;
  }

  .memo {
    display: block;
    width: 100%;
    max-height: 26rem;
    overflow: hidden;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--paper);
    text-align: left;
    color: inherit;
  }

  .memo:hover {
    border-color: var(--accent);
  }

  .hls {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .lbl,
  .written {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 0.85rem;
    color: var(--text-2);
  }

  .hls ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .hls li {
    font-family: var(--read-body);
    font-size: calc(0.95rem * var(--read-scale));
    line-height: 1.45;
    overflow-wrap: anywhere;
  }

  .where {
    display: inline-block;
    margin-right: 2px;
    padding: 0 6px;
    border-radius: 999px;
    background: var(--surface-2);
    color: var(--text-2);
    font-family: var(--font);
    font-size: 0.75rem;
    line-height: 1.6;
    vertical-align: 1px;
  }

  .ex {
    color: var(--text-2);
  }

  mark {
    background: var(--hl);
    color: var(--text);
    border-radius: 2px;
    box-decoration-break: clone;
    -webkit-box-decoration-break: clone;
  }

  .written {
    align-self: flex-start;
    padding: 0;
    border: 0;
    background: none;
  }

  .written:hover {
    color: var(--accent);
  }

  .files {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .thumb {
    width: 88px;
    height: 66px;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    background: var(--surface-2);
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--text-2);
  }

  .thumb img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top center;
    display: block;
  }

  .thumb:hover,
  .fchip:hover {
    border-color: var(--accent);
  }

  .fchip {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    max-width: 100%;
    height: 66px;
    padding: 0 12px 0 10px;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    background: var(--surface);
    color: var(--text);
  }

  .badge {
    flex: none;
    width: 34px;
    height: 34px;
    border-radius: 9px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.02em;
    color: #fff;
    background: #4a5a6a;
  }

  .k-pdf {
    background: #a8323a;
  }
  .k-doc {
    background: #2f5fa8;
  }
  .k-sheet {
    background: #1e7a43;
  }
  .k-slides {
    background: #9a6a12;
  }
  .k-image {
    background: #7a3a8a;
  }

  .fname {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.875rem;
  }
</style>
