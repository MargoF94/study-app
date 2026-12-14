<script lang="ts">
  // A handwriting page: laid out in page units and scaled to the available width, so it looks
  // the same on every device. Writing near the bottom makes room for more; so does More space.
  import { inkBottom } from '../lib/ink';
  import type { Stroke } from '../lib/types';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';
  import InkLayer from './InkLayer.svelte';

  let {
    strokes,
    padWidth,
    height: stored,
    label,
    what,
    class: klass = '',
    onsave,
  }: {
    strokes: Stroke[];
    /** Width of the page in page units. */
    padWidth: number;
    /** Its height in page units, as saved (a new page starts at 0.6 × its width). */
    height?: number;
    label: string;
    /** For the hint on an empty page: "Tap Write to add {what}." */
    what: string;
    class?: string;
    onsave: (patch: { strokes: Stroke[]; height: number; width: number }) => void;
  } = $props();

  const START_HEIGHT = $derived(Math.round(padWidth * 0.6));
  const MORE = $derived(Math.round(padWidth * 0.35));
  const height = $derived(Math.max(stored ?? START_HEIGHT, inkBottom(strokes) + 40));

  let width = $state(0);
  const scale = $derived(width ? width / padWidth : 1);

  function save(next: Stroke[]) {
    // Writing near the bottom makes room for more.
    const h = inkBottom(next) > height - 50 ? height + MORE : height;
    onsave({ strokes: next, height: h, width: padWidth });
  }

  function moreSpace() {
    onsave({ strokes, height: height + MORE, width: padWidth });
  }
</script>

<div class="inkpad {klass}">
  <div class="pad" bind:clientWidth={width} style:height="{height * scale}px">
    <div class="inner" style:width="{padWidth}px" style:transform="scale({scale})" style:height="{height}px">
      <InkLayer {strokes} active={ui.writing} onchange={save} {label} width={padWidth} />
    </div>
    {#if strokes.length === 0 && !ui.writing}
      <p class="hint">Tap <strong>Write</strong> to add {what}.</p>
    {/if}
  </div>
  <div class="row foot">
    <span class="small muted">{ui.pencilOnly ? 'Apple Pencil writes; your finger scrolls.' : 'Pencil, finger or mouse all write.'}</span>
    <button type="button" class="btn small" onclick={moreSpace}><Icon name="plus" size={16} /> More space</button>
  </div>
</div>

<style>
  .inkpad {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .pad {
    position: relative;
    border: 1px solid var(--border);
    border-radius: 12px;
    overflow: hidden;
    background: var(--paper);
  }

  .inner {
    position: relative;
    background-size: 22px 22px;
    transform-origin: top left;
    background-image: radial-gradient(var(--border) 1px, transparent 1px);
  }

  .hint {
    position: absolute;
    left: 0;
    right: 0;
    top: 40%;
    margin: 0;
    padding: 0 12px;
    text-align: center;
    color: var(--text-2);
    font-size: 0.9rem;
    pointer-events: none;
  }

  .foot {
    justify-content: space-between;
  }
</style>
