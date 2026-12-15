<script lang="ts">
  // One planned study time on a day: when and what, a tick for done, a button that opens
  // Google Calendar with it filled in, and edit.
  import { deviceZone, formatDay, formatTime, googleCalendarUrl } from '../lib/calendar';
  import { renderMarkdownInline } from '../lib/markdown';
  import { examColor, planEvent, repeatLabel } from '../lib/plans';
  import { store } from '../lib/store.svelte';
  import type { StudyPlan } from '../lib/types';
  import { appLink } from '../lib/util';
  import Icon from './Icon.svelte';

  let { plan, date, showExam = true, showDay = false }: { plan: StudyPlan; date: string; showExam?: boolean; showDay?: boolean } = $props();

  const exam = $derived(store.exam(plan.examId));
  const color = $derived(examColor(store.exams, plan.examId));
  const done = $derived(!!plan.done?.includes(date));
  const google = $derived(googleCalendarUrl(planEvent(plan, exam?.name ?? '', appLink(`/exam/${plan.examId}`)), deviceZone()));
  const repeat = $derived(repeatLabel(plan, (d) => formatDay(d)));
  const meta = $derived([showExam ? exam?.name : '', repeat].filter(Boolean).join(' · '));
</script>

<div class="prow" class:done style:--c={color}>
  <button type="button" class="tick" role="checkbox" aria-checked={done} aria-label="Done" title={done ? 'Done. Tap to undo.' : 'Tick off when done'} onclick={() => store.toggleDone(plan, date)}>
    {#if done}<Icon name="check" size={16} />{/if}
  </button>
  <div class="body">
    <span class="time">{showDay ? `${formatDay(date)} · ` : ''}{formatTime(plan.start)}–{formatTime(plan.end)}</span>
    <span class="what">{plan.title.trim() || 'Study'}</span>
    {#if meta}<span class="meta">{meta}</span>{/if}
    {#if plan.note?.trim()}<span class="note md">{@html renderMarkdownInline(plan.note)}</span>{/if}
  </div>
  <div class="acts">
    <a class="btn small gbtn" href={google} target="_blank" rel="noopener noreferrer" title="Add to Google Calendar" aria-label="Add to Google Calendar">
      <Icon name="calendarPlus" size={17} /><span class="glabel">Google Calendar</span>
    </a>
    <a class="btn ghost icon" href="#/plan/{plan.id}/edit" aria-label="Edit study time" title="Edit"><Icon name="edit" size={18} /></a>
  </div>
</div>

<style>
  .prow {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 10px 10px 10px 12px;
    border-left: 4px solid var(--c);
    border-radius: 8px;
    background: color-mix(in srgb, var(--c) 9%, var(--surface));
  }

  .tick {
    flex: none;
    width: 26px;
    height: 26px;
    margin-top: 2px;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 2px solid var(--c);
    border-radius: 50%;
    background: var(--surface);
    color: #fff;
    padding: 0;
  }

  .done .tick {
    background: var(--c);
  }

  .body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .time {
    font-size: 0.85rem;
    font-weight: 650;
    color: var(--c);
    font-variant-numeric: tabular-nums;
  }

  .what {
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .done .what {
    text-decoration: line-through;
    color: var(--text-2);
  }

  .meta,
  .note {
    font-size: 0.8rem;
    color: var(--text-2);
    overflow-wrap: anywhere;
  }

  .acts {
    flex: none;
    display: flex;
    align-items: center;
    gap: 2px;
  }

  @media (max-width: 560px) {
    .glabel {
      display: none;
    }
    .gbtn {
      width: 40px;
      padding: 0;
    }
  }
</style>
