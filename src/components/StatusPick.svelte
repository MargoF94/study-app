<script lang="ts">
  // Where you are with a video, as a small coloured pill: tap it to choose another status.
  // The list is the device's own picker (an invisible select over the pill, at full text size
  // so iPhones don't zoom in on it).
  import { STATUS_LABEL, VIDEO_STATUSES, statusOf } from '../lib/courses';
  import { store } from '../lib/store.svelte';
  import type { Video, VideoStatus } from '../lib/types';
  import Icon from './Icon.svelte';

  let { video, label }: { video: Video; label: string } = $props();

  const status = $derived(statusOf(video));
</script>

<span class="pick s-{status}">
  <span class="dot" aria-hidden="true"></span>
  <span class="txt" aria-hidden="true">{STATUS_LABEL[status]}</span>
  <Icon name="down" size={13} />
  <select value={status} aria-label="Status of {label}" onchange={(e) => void store.setVideoStatus(video, e.currentTarget.value as VideoStatus)}>
    {#each VIDEO_STATUSES as s (s.key)}
      <option value={s.key}>{s.label}</option>
    {/each}
  </select>
</span>

<style>
  .pick {
    position: relative;
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    width: 7.9rem;
    height: 30px;
    padding: 0 8px 0 9px;
    border-radius: 999px;
    font-size: 0.78rem;
    font-weight: 650;
    white-space: nowrap;
    background: var(--surface-2);
    color: var(--text-2);
  }

  .pick:focus-within {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }

  .txt {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .dot {
    flex: none;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    border: 2px solid currentColor;
  }

  select {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    min-height: 0;
    opacity: 0;
    font-size: 16px;
    cursor: pointer;
    appearance: none;
  }

  .s-doing {
    background: color-mix(in srgb, var(--warn) 17%, var(--surface));
    color: var(--warn);
  }
  .s-doing .dot {
    background: linear-gradient(90deg, currentColor 50%, transparent 50%);
  }

  .s-done {
    background: var(--ok-soft);
    color: var(--ok);
  }
  .s-done .dot {
    background: currentColor;
  }

  .s-again {
    background: color-mix(in srgb, var(--cat-5) 15%, var(--surface));
    color: var(--cat-5);
  }
  .s-again .dot {
    border-style: dotted;
  }

  .s-skip .txt {
    text-decoration: line-through;
  }
  .s-skip .dot {
    border-width: 0;
    height: 2px;
    border-radius: 1px;
    background: currentColor;
  }
</style>
