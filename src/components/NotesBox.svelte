<script lang="ts">
  // Your notes on a course or one of its videos: a typed note, and handwriting (Write: Apple
  // Pencil pen and highlighter). Both are saved with your data and sync to your other devices.
  // `compact`: the handwriting page only shows once there's handwriting or you're writing.
  import { untrack } from 'svelte';
  import { autosize } from '../lib/autosize';
  import { store } from '../lib/store.svelte';
  import { MEMO_WIDTH, type CourseNote } from '../lib/types';
  import { ui } from '../lib/ui.svelte';
  import { debounce } from '../lib/util';
  import Icon from './Icon.svelte';
  import InkPad from './InkPad.svelte';

  let {
    on,
    target,
    compact = false,
  }: {
    on: CourseNote['on'];
    target: { id: string; examId: string; courseId: string };
    compact?: boolean;
  } = $props();

  const note = $derived(store.courseNotes.get(target.id));
  const strokes = $derived(note?.strokes ?? []);
  const what = $derived(on === 'course' ? 'this course' : 'this video');

  let text = $state(untrack(() => note?.text ?? ''));
  let focused = false;

  // A newer note from another device shows here, unless you're typing in this one.
  $effect(() => {
    const saved = note?.text ?? '';
    untrack(() => {
      if (!focused && saved !== text) text = saved;
    });
  });

  const save = (t: string) => void store.saveCourseNote(on, target, { text: t });
  const saveSoon = debounce(save, 600);
</script>

<div class="notesbox">
  <textarea
    class="tnote"
    rows="3"
    bind:value={text}
    use:autosize={[target.id, ui.textScale, store.settings.font]}
    placeholder="Type your notes on {what}"
    aria-label="Your typed notes on {what}"
    onfocus={() => (focused = true)}
    oninput={() => saveSoon(text)}
    onblur={() => {
      focused = false;
      save(text);
    }}
  ></textarea>
  {#if !compact || strokes.length || ui.writing}
    <InkPad
      {strokes}
      padWidth={note?.width ?? MEMO_WIDTH}
      height={note?.height}
      label="Your handwritten notes on {what}"
      what="handwritten notes"
      onsave={(patch) => void store.saveCourseNote(on, target, patch)}
    />
  {:else}
    <div>
      <button type="button" class="btn small" onclick={() => (ui.writing = true)}><Icon name="pen" size={16} /> Write by hand</button>
    </div>
  {/if}
</div>

<style>
  .notesbox {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .tnote {
    min-height: 0;
    font-family: var(--read-body);
    font-size: calc(1rem * var(--read-scale));
    line-height: 1.5;
  }
</style>
