<script lang="ts">
  // Notes on an exam, a course or a video: typed (Markdown) and handwritten (Write: Apple Pencil
  // pen and highlighter). Both are saved with your data and sync to your other devices.
  import { untrack } from 'svelte';
  import { store } from '../lib/store.svelte';
  import { MEMO_WIDTH, type Stroke } from '../lib/types';
  import { ui } from '../lib/ui.svelte';
  import { debounce } from '../lib/util';
  import InkPad from './InkPad.svelte';
  import MarkdownNote from './MarkdownNote.svelte';

  interface Saved {
    text?: string;
    strokes: Stroke[];
    height?: number;
    width?: number;
  }

  let {
    id,
    note,
    what,
    save,
  }: {
    /** The exam's, course's or video's id. */
    id: string;
    note: Saved | undefined;
    /** "this exam", "this course", "this video". */
    what: string;
    save: (patch: Partial<Saved>) => void;
  } = $props();

  const strokes = $derived(note?.strokes ?? []);

  let text = $state(untrack(() => note?.text ?? ''));
  let focused = false;

  // A newer note from another device shows here, unless you're typing in this one.
  $effect(() => {
    const saved = note?.text ?? '';
    untrack(() => {
      if (!focused && saved !== text) text = saved;
    });
  });

  const saveText = (t: string) => save({ text: t });
  const saveSoon = debounce(saveText, 600);
  const saveNow = (t: string) => {
    saveSoon.flush();
    saveText(t);
  };
</script>

<div class="notesbox">
  <MarkdownNote
    bind:value={text}
    label="Your typed notes on {what}"
    placeholder="Type your notes on {what}"
    deps={[id, ui.textScale, store.settings.font]}
    onfocus={() => (focused = true)}
    oninput={saveSoon}
    onblur={(t) => {
      focused = false;
      saveNow(t);
    }}
    onchange={saveNow}
  />
  <InkPad {strokes} padWidth={note?.width ?? MEMO_WIDTH} height={note?.height} label="Your handwritten notes on {what}" what="handwritten notes" onsave={save} />
</div>

<style>
  .notesbox {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
</style>
