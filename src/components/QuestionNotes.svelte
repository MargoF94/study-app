<script lang="ts">
  // Every question you've made notes on, in one place (the exam Notes page's Questions tab):
  // set by set, in question order, with a search and a filter by kind of note.
  import { untrack } from 'svelte';
  import { bySet, matchesFilter, notesSearchText, NOTES_FILTERS, type NotesFilter } from '../lib/qnotes';
  import { router } from '../lib/router.svelte';
  import { store } from '../lib/store.svelte';
  import type { Question } from '../lib/types';
  import { ui } from '../lib/ui.svelte';
  import { normalize, plural } from '../lib/util';
  import Icon from './Icon.svelte';
  import QuestionNoteItem from './QuestionNoteItem.svelte';

  let { examId, at = '' }: { examId: string; at?: string } = $props();

  const PAGE = 30;
  const setName = (setId: string) => store.setsById.get(setId)?.name ?? '';

  let search = $state('');
  let filter = $state<NotesFilter>('all');
  let limit = $state(PAGE);
  /** The question whose note you're typing in: it stays listed even if you empty the note. */
  let typingIn = $state<string | null>(null);

  const items = $derived(store.questionsOf(examId).map((q) => ({ q, n: store.notesOn(q) })));
  const noted = $derived(items.filter((x) => x.q.id === typingIn || matchesFilter(x.n, 'all')));
  const counts = $derived(new Map(NOTES_FILTERS.map(([f]) => [f, noted.filter((x) => matchesFilter(x.n, f)).length])));
  /** What's shown, set by set: also the order Open steps through. */
  const shown = $derived.by(() => {
    const s = normalize(search);
    const hits = noted.filter((x) => x.q.id === typingIn || (matchesFilter(x.n, filter) && (!s || notesSearchText(x.q, x.n, setName(x.q.setId)).includes(s))));
    return bySet(hits).flatMap((g) => g.items);
  });
  const groups = $derived(bySet(shown.slice(0, limit)));

  $effect(() => {
    void search;
    void filter;
    limit = PAGE;
  });

  // Back from a question: its card is where you left it.
  let target = untrack(() => at);
  $effect(() => {
    if (!target) return;
    const i = shown.findIndex((x) => x.q.id === target);
    if (i >= limit) {
      limit = i + 10;
      return;
    }
    const el = i >= 0 ? document.querySelector<HTMLElement>(`[data-q="${CSS.escape(target)}"]`) : null;
    target = '';
    el?.scrollIntoView({ block: 'start' });
    router.setQuery({ at: undefined });
  });

  async function open(q: Question) {
    const ids = shown.map((x) => x.q.id);
    await store.startSession(examId, { ids, index: Math.max(0, ids.indexOf(q.id)), label: 'Questions with notes' });
    ui.setMode('notes');
    router.go(`/exam/${examId}/study?from=notes`);
  }
</script>

{#if noted.length === 0}
  <div class="card stack none">
    <p class="m0"><strong>No notes on single questions yet.</strong></p>
    <p class="m0 small muted">
      On a question in Notes mode you can type a note, write a memo with Apple Pencil, highlight words and add screenshots. They all show up here, question by question.
    </p>
    <a class="btn small browse" href="#/exam/{examId}/questions"><Icon name="list" size={17} /> Browse questions</a>
  </div>
{:else}
  <label class="search">
    <Icon name="search" />
    <input type="search" bind:value={search} placeholder="Search your notes and questions" aria-label="Search question notes" />
  </label>
  <div class="chips" role="group" aria-label="Show">
    {#each NOTES_FILTERS as [f, label] (f)}
      {#if f === 'all' || counts.get(f) || filter === f}
        <button type="button" class="chip" class:accent={filter === f} aria-pressed={filter === f} onclick={() => (filter = f)}>
          {label} <span class="cnt">{counts.get(f) ?? 0}</span>
        </button>
      {/if}
    {/each}
  </div>
  <p class="small muted m0" role="status">
    {#if shown.length}
      {plural(shown.length, 'question')} · tap Open to go to a question
    {:else}
      No notes match{search.trim() ? ` “${search.trim()}”` : ''}.
    {/if}
  </p>

  {#each groups as g (g.setId)}
    <section class="set stack" aria-label={setName(g.setId) || 'Questions'}>
      <h2 class="sethead m0">{setName(g.setId) || 'Questions'}</h2>
      {#each g.items as { q, n } (q.id)}
        <QuestionNoteItem
          question={q}
          notes={n}
          onopen={() => open(q)}
          onediting={(on) => {
            if (on) typingIn = q.id;
            else if (typingIn === q.id) typingIn = null;
          }}
        />
      {/each}
    </section>
  {/each}
  {#if shown.length > limit}
    <button type="button" class="btn" onclick={() => (limit += PAGE)}>Show more ({shown.length - limit} left)</button>
  {/if}
{/if}

<style>
  .none {
    gap: 10px;
  }

  .browse {
    align-self: flex-start;
  }

  .search {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 12px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    color: var(--text-2);
  }

  .search input {
    border: 0;
    background: none;
    padding-left: 0;
  }

  .search input:focus {
    outline: none;
  }

  .search:focus-within {
    outline: 2px solid var(--accent);
  }

  .chip {
    border: 0;
    min-height: 34px;
  }

  .cnt {
    font-size: 0.75rem;
    opacity: 0.75;
  }

  .set {
    gap: 10px;
  }

  .sethead {
    font-size: 0.8rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--text-2);
    margin-top: 4px;
  }
</style>
