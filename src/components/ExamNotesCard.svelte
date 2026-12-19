<script lang="ts">
  // The exam page's Notes card: the start of your notes on the whole exam, and the way to them
  // and to your notes on single questions.
  import { renderMarkdown } from '../lib/markdown';
  import { store } from '../lib/store.svelte';
  import { plural } from '../lib/util';
  import Icon from './Icon.svelte';

  let { examId }: { examId: string } = $props();

  const note = $derived(store.examNotes.get(examId));
  const text = $derived(note?.text?.trim() ?? '');
  const hand = $derived((note?.strokes.length ?? 0) > 0);
  const html = $derived(text ? renderMarkdown(text) : '');
  const noted = $derived(store.notedCount(examId));

  // Long notes fade out at the bottom of the card.
  let peek = $state<HTMLElement>();
  let tall = $state(false);
  $effect(() => {
    void html;
    const el = peek;
    if (!el) return;
    const fits = () => (tall = el.scrollHeight > el.clientHeight + 1);
    fits();
    const watch = new ResizeObserver(fits);
    watch.observe(el);
    return () => watch.disconnect();
  });
</script>

<section class="card stack enotes" aria-label="Notes on the exam">
  <div class="head">
    <h2 class="m0">Notes</h2>
    <a class="btn small" href="#/exam/{examId}/notes">
      {#if text || hand}<Icon name="note" size={17} /> Open notes{:else}<Icon name="plus" size={17} /> Add notes{/if}
    </a>
  </div>
  {#if text}
    <!-- The notes themselves can't be tapped here: tapping opens them. -->
    <a class="peek" href="#/exam/{examId}/notes" aria-label="Open your notes on this exam">
      <div class="md" class:tall bind:this={peek} inert>{@html html}</div>
    </a>
  {/if}
  {#if hand}
    <a class="hand small" href="#/exam/{examId}/notes"><Icon name="pen" size={15} /> Handwritten notes</a>
  {/if}
  {#if !text && !hand}
    <p class="small muted m0">
      Notes on the whole exam: key facts, weak spots, what to review. Type them (Markdown works) or write them by hand with Apple Pencil.{#if !noted}
        Your notes on single questions will show up here too.{/if}
    </p>
  {/if}
  {#if noted}
    <a class="qnotes" href="#/exam/{examId}/notes?tab=questions">
      <Icon name="list" size={18} />
      <span>Notes on {plural(noted, 'question')}</span>
      <Icon name="next" size={18} />
    </a>
  {/if}
</section>

<style>
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .peek {
    display: block;
    color: inherit;
    text-decoration: none;
  }

  .peek .md {
    max-height: 12em;
    overflow: hidden;
    font-family: var(--read-body);
    font-size: calc(0.95rem * var(--read-scale));
  }

  .peek .md.tall {
    -webkit-mask-image: linear-gradient(to bottom, #000 60%, transparent);
    mask-image: linear-gradient(to bottom, #000 60%, transparent);
  }

  .hand {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    width: fit-content;
  }

  .qnotes {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 0 -1rem -1rem;
    padding: 12px 1rem;
    border-top: 1px solid var(--surface-2);
    color: var(--text);
    text-decoration: none;
  }

  .qnotes span {
    flex: 1;
  }

  .qnotes > :global(svg) {
    color: var(--text-2);
  }

  .qnotes:hover {
    background: var(--surface-2);
    border-bottom-left-radius: var(--radius);
    border-bottom-right-radius: var(--radius);
  }
</style>
