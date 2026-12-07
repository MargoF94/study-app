<script lang="ts">
  // A live countdown: days, hours, minutes and seconds until `to`.
  import { remaining } from '../lib/calendar';
  import { clock } from '../lib/clock.svelte';

  let { to, size = 'big' }: { to: Date; size?: 'big' | 'small' } = $props();

  $effect(() => clock.use());

  const left = $derived(remaining(to, clock.now));
  const pad = (n: number) => String(n).padStart(2, '0');
  const label = $derived(`${left.days} days, ${left.hours} hours and ${left.minutes} minutes to go`);
</script>

<div class="count {size}" role="timer" aria-label={label}>
  <span class="part"><span class="num">{left.days}</span><span class="unit">{left.days === 1 ? 'day' : 'days'}</span></span>
  <span class="part"><span class="num">{pad(left.hours)}</span><span class="unit">hours</span></span>
  <span class="part"><span class="num">{pad(left.minutes)}</span><span class="unit">min</span></span>
  <span class="part"><span class="num">{pad(left.seconds)}</span><span class="unit">sec</span></span>
</div>

<style>
  .count {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
  }

  .part {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 8px 4px 6px;
    border-radius: 10px;
    background: var(--surface-2);
  }

  .num {
    font-size: 1.9rem;
    font-weight: 700;
    line-height: 1.1;
    font-variant-numeric: tabular-nums;
    color: var(--text);
  }

  .unit {
    font-size: 0.72rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--text-2);
  }

  .small {
    gap: 6px;
  }

  .small .part {
    padding: 5px 2px 4px;
  }

  .small .num {
    font-size: 1.25rem;
  }

  .small .unit {
    font-size: 0.65rem;
  }
</style>
