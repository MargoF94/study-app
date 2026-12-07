<script lang="ts">
  // Your study calendar, a month at a time: planned study time and exam days. Tap a day to see
  // it below the month, plan study time on it, tick study off, or put it in Google Calendar.
  import { untrack } from 'svelte';
  import Countdown from '../components/Countdown.svelte';
  import Icon from '../components/Icon.svelte';
  import PlanRow from '../components/PlanRow.svelte';
  import TopBar from '../components/TopBar.svelte';
  import {
    addMinutes,
    dateKey,
    examPhase,
    examStart,
    formatDay,
    formatMonth,
    formatTime,
    icsFile,
    isDate,
    isTime,
    localDate,
    monthGrid,
    occurrences,
    weekdayNames,
    type CalendarEvent,
  } from '../lib/calendar';
  import { clock } from '../lib/clock.svelte';
  import { examColor, planEvent, plansOn, upcoming } from '../lib/plans';
  import { router } from '../lib/router.svelte';
  import { store } from '../lib/store.svelte';
  import { toasts } from '../lib/toast.svelte';
  import type { Exam, StudyPlan } from '../lib/types';
  import { appLink, downloadText, plural } from '../lib/util';

  $effect(() => clock.use());
  const todayKey = $derived(dateKey(clock.now));

  const start = untrack(() => {
    const q = router.route.query;
    const day = q.get('day') ?? '';
    const exam = q.get('exam') ?? '';
    return { day: isDate(day) ? day : dateKey(new Date()), exam: exam && store.exam(exam) ? exam : 'all' };
  });
  let selected = $state(start.day);
  let year = $state(localDate(start.day).getFullYear());
  let month = $state(localDate(start.day).getMonth());
  let filter = $state(start.exam);

  // The address keeps the day and exam shown, so coming back from editing shows the same.
  $effect(() => {
    const day = selected;
    const exam = filter === 'all' ? undefined : filter;
    untrack(() => router.setQuery({ day, exam })); // not on the address itself: it changes it
  });

  const names = weekdayNames();
  const exams = $derived(filter === 'all' ? store.exams : store.exams.filter((e) => e.id === filter));
  const plans = $derived(filter === 'all' ? store.plans : store.plans.filter((p) => p.examId === filter));
  const weeks = $derived(monthGrid(year, month));

  /** What's on each day shown: planned study (earliest first) and exams. */
  const onDay = $derived.by(() => {
    const from = weeks[0][0];
    const to = weeks[weeks.length - 1][6];
    const map = new Map<string, { plans: StudyPlan[]; exams: Exam[] }>();
    const at = (d: string) => {
      let v = map.get(d);
      if (!v) map.set(d, (v = { plans: [], exams: [] }));
      return v;
    };
    for (const p of plans) for (const d of occurrences(p, from, to)) at(d).plans.push(p);
    for (const e of exams) if (e.examDate) at(e.examDate).exams.push(e);
    for (const v of map.values()) v.plans.sort((a, b) => a.start.localeCompare(b.start));
    return map;
  });

  const dayPlans = $derived(plansOn(plans, selected));
  const dayExams = $derived(exams.filter((e) => e.examDate === selected));
  // Not repeating what's listed for the day shown.
  const soon = $derived(upcoming(plans, todayKey, 5 + plansOn(plans, selected).length).filter((x) => x.date !== selected).slice(0, 5));
  const newPlan = $derived(`#/plan/new?date=${selected}${filter !== 'all' ? `&exam=${filter}` : ''}`);
  const color = (examId: string) => examColor(store.exams, examId);

  function show(d: string) {
    selected = d;
    const dt = localDate(d);
    year = dt.getFullYear();
    month = dt.getMonth();
  }

  function step(n: number) {
    const d = new Date(year, month + n, 1);
    year = d.getFullYear();
    month = d.getMonth();
  }

  /** Every planned study time and exam day (of the exams shown) as one .ics file. */
  function exportIcs() {
    const events: CalendarEvent[] = plans.map((p) => planEvent(p, store.exam(p.examId)?.name ?? '', appLink(`/exam/${p.examId}`)));
    for (const e of exams) {
      if (!e.examDate) continue;
      const time = isTime(e.examTime) ? e.examTime : undefined;
      events.push({ id: `exam-${e.id}`, title: `Exam: ${e.name}`, date: e.examDate, start: time, end: time ? addMinutes(time, 120) : undefined, details: `Good luck!\n\nStudy Log: ${appLink(`/exam/${e.id}`)}` });
    }
    if (!events.length) return void toasts.show('Nothing to add yet: plan some study time first.', 'error');
    downloadText('study-calendar.ics', icsFile(events, new Date()), 'text/calendar');
    toasts.show(`Saved ${plural(events.length, 'event')} to add to your calendar.`);
  }
</script>

<TopBar back="#/" backLabel="Exams" title="Calendar">
  {#snippet actions()}
    <a class="btn primary small" href={newPlan}><Icon name="plus" size={17} /> Study time</a>
  {/snippet}
</TopBar>

<div class="page-body stack cal-page">
  {#if store.exams.length > 1}
    <div class="chips" role="group" aria-label="Exams shown">
      <button type="button" class="chip" class:accent={filter === 'all'} aria-pressed={filter === 'all'} onclick={() => (filter = 'all')}>All exams</button>
      {#each store.exams as e (e.id)}
        <button type="button" class="chip" class:accent={filter === e.id} aria-pressed={filter === e.id} onclick={() => (filter = e.id)}>
          <span class="dot" style:background={color(e.id)}></span>{e.name}
        </button>
      {/each}
    </div>
  {/if}

  <section class="card month" aria-label="Month">
    <div class="mhead">
      <button type="button" class="btn ghost icon" aria-label="Previous month" onclick={() => step(-1)}><Icon name="back" /></button>
      <h1 class="mtitle">{formatMonth(year, month)}</h1>
      <button type="button" class="btn ghost icon" aria-label="Next month" onclick={() => step(1)}><Icon name="next" /></button>
      <button type="button" class="btn small" onclick={() => show(todayKey)}>Today</button>
    </div>
    <div class="grid" role="grid" aria-label={formatMonth(year, month)}>
      {#each names as n (n)}
        <span class="wd" role="columnheader">{n}</span>
      {/each}
      {#each weeks as week (week[0])}
        {#each week as d (d)}
          {@const v = onDay.get(d)}
          {@const dt = localDate(d)}
          <button
            type="button"
            class="day"
            class:other={dt.getMonth() !== month}
            class:today={d === todayKey}
            class:sel={d === selected}
            class:examday={!!v?.exams.length}
            aria-pressed={d === selected}
            aria-label="{formatDay(d, clock.now, true)}{v?.exams.length ? ', exam' : ''}{v?.plans.length ? `, ${plural(v.plans.length, 'study time')}` : ''}"
            onclick={() => show(d)}
          >
            <span class="num"><span class="n">{dt.getDate()}</span></span>
            {#each v?.exams ?? [] as e (e.id)}
              <span class="item exam"><Icon name="flag" size={11} /><span class="itext">Exam</span></span>
            {/each}
            {#each (v?.plans ?? []).slice(0, 3) as p (p.id)}
              <span class="item" class:done={p.done?.includes(d)} style:--c={color(p.examId)}>
                <span class="itext">{p.start} {p.title.trim() || store.exam(p.examId)?.name || ''}</span>
              </span>
            {/each}
            {#if (v?.plans.length ?? 0) > 3}<span class="more">+{v!.plans.length - 3}</span>{/if}
          </button>
        {/each}
      {/each}
    </div>
  </section>

  <section class="card agenda" aria-label="Selected day">
    <div class="ahead">
      <h2 class="m0">{selected === todayKey ? 'Today' : formatDay(selected, clock.now, true)}</h2>
      <a class="btn small" href={newPlan}><Icon name="plus" size={16} /> Study time</a>
    </div>
    {#each dayExams as e (e.id)}
      {@const at = examStart(e)}
      <a class="examrow" href="#/exam/{e.id}">
        <Icon name="flag" size={20} />
        <span class="etext"><strong>Exam:</strong> {e.name}{isTime(e.examTime) ? ` · ${formatTime(e.examTime)}` : ''}</span>
      </a>
      {#if at && examPhase(e, clock.now) === 'ahead'}<Countdown to={at} size="small" />{/if}
    {/each}
    {#each dayPlans as p (p.id)}
      <PlanRow plan={p} date={selected} showExam={store.exams.length > 1} />
    {:else}
      {#if !dayExams.length}<p class="small muted m0">Nothing planned.</p>{/if}
    {/each}
  </section>

  {#if soon.length}
    <section class="card agenda" aria-label="Coming up">
      <h2 class="m0">Coming up</h2>
      {#each soon as x (x.plan.id + x.date)}
        <PlanRow plan={x.plan} date={x.date} showExam={store.exams.length > 1} showDay />
      {/each}
    </section>
  {/if}

  <section class="card stack apps">
    <h2 class="m0">In your calendar app</h2>
    <p class="small m0">Each study time has a <strong>Google Calendar</strong> button: it opens Google Calendar with it filled in, ready to save (repeats included). Google Calendar keeps its own copy, so after changing a study time here, add it there again.</p>
    <p class="small m0">To add all of them and your exam days at once, save them as one file. On iPad, open it to add them to the Calendar app; in Google Calendar on a computer, use Settings → Import.</p>
    <div><button type="button" class="btn" onclick={exportIcs}><Icon name="download" size={18} /> Save all as a calendar file (.ics)</button></div>
  </section>
</div>

<style>
  .mhead {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-bottom: 8px;
  }

  .mtitle {
    flex: 1;
    margin: 0;
    text-align: center;
    font-size: 1.2rem;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 3px;
  }

  .wd {
    padding: 2px 0 4px;
    text-align: center;
    font-size: 0.72rem;
    font-weight: 650;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--text-2);
  }

  .day {
    min-height: 92px;
    padding: 4px;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 2px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface);
    color: var(--text);
    text-align: left;
    overflow: hidden;
  }

  .day.other {
    background: var(--surface-2);
    color: var(--text-2);
  }

  .day.sel {
    border-color: var(--accent);
    box-shadow: inset 0 0 0 1px var(--accent);
  }

  .num {
    align-self: flex-start;
    display: flex;
  }

  .n {
    min-width: 24px;
    height: 24px;
    padding: 0 4px;
    border-radius: 999px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 0.85rem;
    font-weight: 650;
  }

  .today .n {
    background: var(--accent);
    color: var(--accent-contrast);
  }

  .item {
    display: flex;
    align-items: center;
    gap: 3px;
    padding: 1px 4px;
    border-radius: 4px;
    border-left: 3px solid var(--c);
    background: color-mix(in srgb, var(--c) 14%, var(--surface));
    font-size: 0.7rem;
    line-height: 1.35;
    white-space: nowrap;
    overflow: hidden;
  }

  .item.done {
    opacity: 0.55;
    text-decoration: line-through;
  }

  .item.exam {
    --c: var(--danger);
    color: var(--danger);
    font-weight: 700;
  }

  .itext {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .more {
    font-size: 0.7rem;
    color: var(--text-2);
    padding-left: 4px;
  }

  /* Phones: dots instead of text in the days. */
  @media (max-width: 600px) {
    .day {
      min-height: 52px;
      align-items: center;
      flex-flow: row wrap;
      align-content: flex-start;
      justify-content: center;
      gap: 3px;
      padding: 3px 2px;
    }
    .num {
      width: 100%;
      justify-content: center;
    }
    .item {
      width: 7px;
      height: 7px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: var(--c);
    }
    .item.exam {
      width: auto;
      height: auto;
      background: none;
    }
    .itext,
    .more {
      display: none;
    }
  }

  .agenda {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .ahead {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .examrow {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    border-radius: 8px;
    border-left: 4px solid var(--danger);
    background: var(--danger-soft);
    color: var(--text);
    text-decoration: none;
  }

  .examrow > :global(svg) {
    color: var(--danger);
  }

  .dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    display: inline-block;
    margin-right: 6px;
  }
</style>
