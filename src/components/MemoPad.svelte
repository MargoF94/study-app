<script lang="ts">
  // A handwritten memo page for one question.
  import { store } from '../lib/store.svelte';
  import { MEMO_WIDTH, PAGE_WIDTH, type Question } from '../lib/types';
  import InkPad from './InkPad.svelte';

  let { question }: { question: Question } = $props();

  const ink = $derived(store.inkFor(question.id, 'memo'));
  // Memos written before pads were wide keep their original width, so nothing moves.
  const padWidth = $derived(ink ? (ink.width ?? PAGE_WIDTH) : MEMO_WIDTH);
</script>

<InkPad
  class="memo"
  strokes={ink?.strokes ?? []}
  {padWidth}
  height={ink?.height}
  label="Handwritten memo"
  what="a handwritten memo"
  onsave={(patch) => void store.saveInk(question, 'memo', patch)}
/>
