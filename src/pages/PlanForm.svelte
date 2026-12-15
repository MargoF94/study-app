<script lang="ts">
  // Plan study time (?exam=&date=), or change one (id): which exam, what, when, how often.
  import { untrack } from 'svelte';
  import Icon from '../components/Icon.svelte';
  import TopBar from '../components/TopBar.svelte';
  import { addDays, addMinutes, daysBetween, deviceZone, formatDay, googleCalendarUrl, isDate, isTime, minutesOf, weekday, weekdayNames } from '../lib/calendar';
  import { autosize } from '../lib/autosize';
  import { planEvent } from '../lib/plans';
  import { router } from '../lib/router.svelte';
  import { store } from '../lib/store.svelte';
  import { toasts } from '../lib/toast.svelte';
  import type { StudyPlan } from '../lib/types';
  import { appLink, newId, today } from '../lib/util';

  let { id }: { id?: string } = $props();

  const { original, examPreset, datePreset } = untrack(() => {
    const original = id ? store.plansById.get(id) : undefined;
    const q = router.route.query;
    const exam = q.get('exam') ?? '';
    const date = q.get('date') ?? '';
    return { original, examPreset: store.exam(exam) ? exam : undefined, datePreset: isDate(date) ? date : undefined };
  });

  let examId = $state(original?.examId ?? examPreset ?? store.exams[0]?.id ?? '');
  let title = $state(original?.title ?? '');
  let date = $state(original?.date ?? datePreset ?? today());
  let start = $state(original?.start ?? '19:00');
  let end = $state(original?.end ?? '20:00');
  let weekly = $state(!!original?.days?.length);
  let days = $state<number[]>(original?.days ?? []);
  let until = $state(original?.until ?? '');
  let note = $state(original?.note ?? '');
  let error = $state('');

  const exam = $derived(store.exam(examId));
  const names = weekdayNames();

  /** Until the exam, when it's later; else four weeks. */
  function defaultUntil(from: string): string {
    const e = store.exam(examId)?.examDate;
    return e && isDate(e) && daysBetween(from, e) > 0 ? e : addDays(from, 27);
  }

  function setWeekly(on: boolean) {
    weekly = on;
    if (on && !days.length && isDate(date)) days = [weekday(date)];
    if (on && !until && isDate(date)) until = defaultUntil(date);
  }

  function toggleDay(d: number) {
    days = days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort();
  }

  // Changing the start keeps the length.
  let lastStart = untrack(() => start);
  function startChanged() {
    if (isTime(start) && isTime(lastStart) && isTime(end)) {
      const length = (minutesOf(end) - minutesOf(lastStart) + 1440) % 1440 || 60;
      end = addMinutes(start, length);
    }
    lastStart = start;
  }

  const problem = $derived.by(() => {
    if (!exam) return 'Choose an exam.';
    if (!isDate(date)) return 'Choose a day.';
    if (!isTime(start) || !isTime(end)) return 'Choose when it starts and ends.';
    if (start === end) return 'It ends when it starts: choose another end time.';
    if (weekly && !days.length) return 'Choose the days of the week it repeats on.';
    if (weekly && until && (!isDate(until) || daysBetween(date, until) < 0)) return 'It should repeat until a day after it starts.';
    return '';
  });

  function record(): StudyPlan {
    const now = '';
    return {
      ...(original ?? { id: newId(), createdAt: now, updatedAt: now }),
      examId,
      title: title.trim(),
      date,
      start,
      end,
      days: weekly ? [...days].sort() : undefined,
      until: weekly && until ? until : undefined,
      note: note.trim() || undefined,
    } as StudyPlan;
  }

  const google = $derived(!problem && exam ? googleCalendarUrl(planEvent(record(), exam.name, appLink(`/exam/${examId}`)), deviceZone()) : '');

  function back() {
    router.back(`/calendar?day=${date}`);
  }

  async function save(e: Event) {
    e.preventDefault();
    error = problem;
    if (error) return;
    await store.savePlan(record());
    toasts.show(original ? 'Study time saved.' : 'Study time added.');
    back();
  }

  async function remove() {
    if (!original || !confirm(original.days?.length ? 'Delete this study time, on every day it repeats?' : 'Delete this study time?')) return;
    await store.deletePlan(original);
    toasts.show('Study time deleted.');
    back();
  }
</script>

<TopBar title={original ? 'Edit study time' : 'Plan study time'} sub={exam?.name}>
  {#snippet actions()}
    <button type="button" class="btn ghost" onclick={back}>Cancel</button>
    <button type="submit" form="pform" class="btn primary">Save</button>
  {/snippet}
</TopBar>

{#if id && !original}
  <div class="page-body"><div class="card empty">This study time no longer exists.</div></div>
{:else if !store.exams.length}
  <div class="page-body"><div class="card empty">Add an exam first. <a href="#/">Your exams</a></div></div>
{:else}
  <form id="pform" class="page-body stack" novalidate onsubmit={save}>
    {#if store.exams.length > 1}
      <label class="field">
        <span>Exam</span>
        <select bind:value={examId}>
          {#each store.exams as e (e.id)}<option value={e.id}>{e.name}</option>{/each}
        </select>
      </label>
    {/if}

    <label class="field">
      <span>What to study (optional)</span>
      <input bind:value={title} placeholder="e.g. Practice exam 3, or wrong answers" />
    </label>

    <div class="grid-3 when">
      <label class="field"><span>Day</span><input type="date" bind:value={date} /></label>
      <label class="field"><span>From</span><input type="time" bind:value={start} onchange={startChanged} /></label>
      <label class="field"><span>To</span><input type="time" bind:value={end} /></label>
    </div>

    <div class="field">
      <span>Repeat</span>
      <div class="segs" role="group" aria-label="Repeat">
        <button type="button" class:on={!weekly} aria-pressed={!weekly} onclick={() => setWeekly(false)}>Just this day</button>
        <button type="button" class:on={weekly} aria-pressed={weekly} onclick={() => setWeekly(true)}>Every week</button>
      </div>
    </div>

    {#if weekly}
      <div class="field">
        <span>On</span>
        <div class="wdays" role="group" aria-label="Days of the week">
          {#each names as n, d (d)}
            <button type="button" class="wday" class:on={days.includes(d)} aria-pressed={days.includes(d)} onclick={() => toggleDay(d)}>{n}</button>
          {/each}
        </div>
        <span class="row small">
          <button type="button" class="linkish" onclick={() => (days = [0, 1, 2, 3, 4, 5, 6])}>Every day</button>
          <button type="button" class="linkish" onclick={() => (days = [1, 2, 3, 4, 5])}>Weekdays</button>
          <button type="button" class="linkish" onclick={() => (days = [0, 6])}>Weekends</button>
        </span>
      </div>
      <label class="field">
        <span>Until</span>
        <input type="date" bind:value={until} min={date} />
        <span class="small muted">{until && isDate(until) ? `The last day is ${formatDay(until)}${exam?.examDate && until === exam.examDate ? ' (the exam day)' : ''}.` : 'Leave it empty to keep repeating.'}</span>
      </label>
    {/if}

    <label class="field">
      <span>Note (optional)</span>
      <textarea rows="2" bind:value={note} use:autosize={null} placeholder="e.g. Start with the flagged questions"></textarea>
      <span class="small muted">Markdown works here: **bold**, *italic*, [a link](https://…).</span>
    </label>

    {#if error}<p class="error" role="alert">{error}</p>{/if}

    <div class="row">
      <button class="btn primary">Save</button>
      {#if google}
        <a class="btn" href={google} target="_blank" rel="noopener noreferrer"><Icon name="calendarPlus" size={18} /> Add to Google Calendar</a>
      {/if}
      {#if original}<button type="button" class="btn danger" onclick={remove}><Icon name="trash" /> Delete</button>{/if}
    </div>
    <p class="small muted m0">Add to Google Calendar opens Google Calendar with this study time filled in, ready to save. It keeps its own copy: after changing a study time here, add it there again.</p>
  </form>
{/if}

<style>
  .when {
    grid-template-columns: 2fr 1fr 1fr;
  }

  @media (max-width: 520px) {
    .when {
      grid-template-columns: 1fr 1fr;
    }
    .when > :first-child {
      grid-column: 1 / -1;
    }
  }

  .segs {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4px;
    padding: 4px;
    border-radius: 10px;
    background: var(--surface-2);
  }

  .segs button {
    min-height: 38px;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: var(--text-2);
    font-weight: 600;
  }

  .segs button.on {
    background: var(--surface);
    color: var(--text);
    box-shadow: 0 1px 2px rgb(20 26 32 / 0.15);
  }

  .wdays {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 4px;
  }

  .wday {
    min-height: 40px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface);
    color: var(--text);
    font-weight: 600;
    font-size: 0.85rem;
  }

  .wday.on {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-contrast);
  }

  .linkish {
    border: 0;
    padding: 0;
    background: none;
    color: var(--accent);
    font: inherit;
    font-weight: 600;
  }
</style>
