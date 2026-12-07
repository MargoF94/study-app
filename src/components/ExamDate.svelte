<script lang="ts">
  // The exam's date on its page: a countdown, and a button to put the exam in Google Calendar.
  // Without a date, a prompt to add one.
  import { addMinutes, daysBetween, dateKey, deviceZone, examPhase, examStart, formatDay, formatTime, googleCalendarUrl, isTime, relativeDay } from '../lib/calendar';
  import { clock } from '../lib/clock.svelte';
  import type { Exam } from '../lib/types';
  import { appLink } from '../lib/util';
  import Countdown from './Countdown.svelte';
  import Icon from './Icon.svelte';

  let { exam }: { exam: Exam } = $props();

  $effect(() => clock.use());

  const start = $derived(examStart(exam));
  const phase = $derived(examPhase(exam, clock.now));
  const when = $derived(exam.examDate ? `${formatDay(exam.examDate, clock.now, true)}${isTime(exam.examTime) ? ` · ${formatTime(exam.examTime)}` : ''}` : '');
  // Two hours long in Google Calendar (change it there); all day when there's no time.
  const google = $derived(
    exam.examDate
      ? googleCalendarUrl(
          {
            id: exam.id,
            title: `Exam: ${exam.name}`,
            date: exam.examDate,
            start: isTime(exam.examTime) ? exam.examTime : undefined,
            end: isTime(exam.examTime) ? addMinutes(exam.examTime, 120) : undefined,
            details: `Good luck!\n\nStudy Log: ${appLink(`/exam/${exam.id}`)}`,
          },
          deviceZone(),
        )
      : '',
  );
</script>

{#if phase === 'none' || !start}
  <a class="card setdate" href="#/exam/{exam.id}/edit">
    <Icon name="calendar" size={22} />
    <span><strong>When is the exam?</strong> <span class="muted">Add its date to see a countdown.</span></span>
    <Icon name="next" size={18} />
  </a>
{:else}
  <section class="card examdate" aria-label="Exam date">
    <div class="head">
      <span class="when"><Icon name="calendar" size={20} /> <span><span class="lbl">Exam</span> {when}</span></span>
      <a class="btn ghost small" href="#/exam/{exam.id}/edit">Change</a>
    </div>
    {#if phase === 'ahead'}
      <Countdown to={start} />
    {:else if phase === 'today'}
      <p class="today m0">Today is exam day. Good luck!</p>
    {:else}
      <p class="muted m0">The exam was {relativeDay(daysBetween(dateKey(clock.now), exam.examDate!))}.</p>
    {/if}
    {#if phase !== 'over'}
      <a class="btn small gcal" href={google} target="_blank" rel="noopener noreferrer"><Icon name="calendar" size={17} /> Add to Google Calendar</a>
    {/if}
  </section>
{/if}

<style>
  .setdate {
    display: flex;
    align-items: center;
    gap: 12px;
    color: var(--text);
    text-decoration: none;
  }

  .setdate > :global(svg:first-child) {
    color: var(--accent);
  }

  .setdate > span {
    flex: 1;
  }

  .examdate {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .when {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 600;
  }

  .when > :global(svg) {
    color: var(--accent);
  }

  .lbl {
    color: var(--text-2);
    font-weight: 600;
    margin-right: 4px;
  }

  .today {
    font-size: 1.15rem;
    font-weight: 650;
    color: var(--ok);
  }

  .gcal {
    align-self: flex-start;
  }
</style>
