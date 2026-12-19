<script lang="ts">
  // Your notes on an exam. Whole exam: typed (Markdown) and handwritten (Write: Apple Pencil pen
  // and highlighter). Questions: your notes on single questions, all in one place. Notes on a
  // course or video are on its page.
  import Icon from '../components/Icon.svelte';
  import InkToolbar from '../components/InkToolbar.svelte';
  import NotesBox from '../components/NotesBox.svelte';
  import QuestionNotes from '../components/QuestionNotes.svelte';
  import TopBar from '../components/TopBar.svelte';
  import { router } from '../lib/router.svelte';
  import { store } from '../lib/store.svelte';
  import { ui } from '../lib/ui.svelte';

  let { examId }: { examId: string } = $props();

  const exam = $derived(store.exam(examId));
  const tab = $derived(router.route.query.get('tab') === 'questions' ? 'questions' : 'exam');
  const noted = $derived(store.notedCount(examId));

  function showTab(t: 'exam' | 'questions') {
    if (t === 'questions') ui.writing = false;
    router.setQuery({ tab: t === 'questions' ? 'questions' : undefined, at: undefined });
  }

  // Undo starts afresh here.
  ui.clearHistory();
</script>

<TopBar back="#/exam/{examId}" backLabel="Exam" title="Notes" sub={exam?.name}>
  {#snippet actions()}
    {#if exam && tab === 'exam'}
      <button type="button" class="btn ghost write" class:on={ui.writing} aria-pressed={ui.writing} onclick={() => (ui.writing = !ui.writing)} title="Write notes by hand">
        <Icon name="pen" /><span class="wl">Write</span>
      </button>
    {/if}
  {/snippet}
</TopBar>

{#if !exam}
  <div class="page-body"><div class="card empty">This exam was deleted. <a href="#/">Back to your exams</a></div></div>
{:else}
  {#if ui.writing && tab === 'exam'}
    <div class="toolbar-wrap"><InkToolbar /></div>
  {/if}

  <div class="page-body stack">
    <div class="segs" role="group" aria-label="Show">
      <button type="button" class:on={tab === 'exam'} aria-pressed={tab === 'exam'} onclick={() => showTab('exam')}>
        Whole exam{#if store.hasExamNote(examId)}<span class="has" aria-label="(has notes)"></span>{/if}
      </button>
      <button type="button" class:on={tab === 'questions'} aria-pressed={tab === 'questions'} onclick={() => showTab('questions')}>
        Questions <span class="cnt">{noted}</span>
      </button>
    </div>

    {#if tab === 'questions'}
      <QuestionNotes {examId} at={router.route.query.get('at') ?? ''} />
    {:else}
      <section class="card">
        <NotesBox id={exam.id} note={store.examNotes.get(exam.id)} what="this exam" save={(patch) => void store.saveExamNote(exam.id, patch)} />
      </section>
      <p class="small muted m0">Your notes on single questions are in the Questions tab. Notes on a video course or one of its videos are on its page.</p>
    {/if}
  </div>
{/if}

<style>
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

  .segs {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 4px;
    padding: 4px;
    border-radius: 10px;
    background: var(--surface-2);
  }

  .segs button {
    min-height: 40px;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: var(--text-2);
    font-weight: 600;
    font-size: 0.9rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
  }

  .segs button.on {
    background: var(--surface);
    color: var(--text);
    box-shadow: 0 1px 2px rgb(20 26 32 / 0.15);
  }

  .cnt {
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--text-2);
  }

  .has {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--accent);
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
