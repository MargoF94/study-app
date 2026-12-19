<script lang="ts" module>
  import { strokePath } from '../lib/ink';
  import type { Stroke } from '../lib/types';

  // Pen shapes take a moment to work out: each stroke's is kept while the stroke exists.
  const shapes = new WeakMap<Stroke, string>();
  function shapeOf(s: Stroke): string {
    let d = shapes.get(s);
    if (d === undefined) {
      d = strokePath(s);
      shapes.set(s, d);
    }
    return d;
  }
</script>

<script lang="ts">
  // Handwriting shown read-only, at the width it was written and cropped to the writing
  // (a question's memo, in the exam's list of question notes).
  let { strokes, width, label }: { strokes: Stroke[]; width: number; label: string } = $props();

  const paths = $derived(strokes.map((s) => ({ s, d: shapeOf(s) })).filter((p) => p.d));

  // From just above the highest stroke to just below the lowest, across the whole page.
  const box = $derived.by(() => {
    let top = Infinity;
    let bottom = 0;
    for (const s of strokes) {
      for (let i = 1; i < s.pts.length; i += 3) {
        top = Math.min(top, s.pts[i] - s.size);
        bottom = Math.max(bottom, s.pts[i] + s.size);
      }
    }
    if (!Number.isFinite(top)) return { top: 0, height: 40 };
    top = Math.max(0, top - 16);
    return { top, height: Math.max(40, bottom + 16 - top) };
  });
</script>

<svg class="inkview" viewBox="0 {box.top} {width} {box.height}" style:aspect-ratio="{width} / {box.height}" role="img" aria-label={label}>
  {#each paths as p, i (i)}
    <path d={p.d} class="c-{p.s.color}" class:marker={p.s.tool === 'marker'} />
  {/each}
</svg>

<style>
  .inkview {
    display: block;
    width: 100%;
    height: auto;
    overflow: hidden;
  }

  path {
    fill: var(--ink-ink);
  }

  .marker {
    opacity: 0.38;
  }

  .c-blue {
    fill: var(--ink-blue);
  }
  .c-red {
    fill: var(--ink-red);
  }
  .c-green {
    fill: var(--ink-green);
  }
  .c-yellow {
    fill: var(--ink-yellow);
  }
  .c-pink {
    fill: var(--ink-pink);
  }
</style>
