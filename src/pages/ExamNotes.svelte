<script lang="ts">
  // Your notes on the whole exam: typed (Markdown) and handwritten (Write: Apple Pencil pen and
  // highlighter). Notes on one question are on the question; on a course or video, on its page.
  import Icon from '../components/Icon.svelte';
  import InkToolbar from '../components/InkToolbar.svelte';
  import NotesBox from '../components/NotesBox.svelte';
  import TopBar from '../components/TopBar.svelte';
  import { store } from '../lib/store.svelte';
  import { ui } from '../lib/ui.svelte';

  let { examId }: { examId: string } = $props();

  const exam = $derived(store.exam(examId));

  // Undo starts afresh here.
  ui.clearHistory();
</script>

<TopBar back="#/exam/{examId}" backLabel="Exam" title="Notes on the exam" sub={exam?.name}>
  {#snippet actions()}
    {#if exam}
      <button type="button" class="btn ghost write" class:on={ui.writing} aria-pressed={ui.writing} onclick={() => (ui.writing = !ui.writing)} title="Write notes by hand">
        <Icon name="pen" /><span class="wl">Write</span>
      </button>
    {/if}
  {/snippet}
</TopBar>

{#if !exam}
  <div class="page-body"><div class="card empty">This exam was deleted. <a href="#/">Back to your exams</a></div></div>
{:else}
  {#if ui.writing}
    <div class="toolbar-wrap"><InkToolbar /></div>
  {/if}

  <div class="page-body stack">
    <section class="card">
      <NotesBox id={exam.id} note={store.examNotes.get(exam.id)} what="this exam" save={(patch) => void store.saveExamNote(exam.id, patch)} />
    </section>
    <p class="small muted m0">Notes on one question are on the question, in Notes mode. Notes on a video course or one of its videos are on its page.</p>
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
