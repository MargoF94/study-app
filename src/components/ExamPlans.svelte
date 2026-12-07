<script lang="ts">
  // The exam's planned study time: the next few, and ways to plan more or see the calendar.
  import { dateKey } from '../lib/calendar';
  import { clock } from '../lib/clock.svelte';
  import { upcoming } from '../lib/plans';
  import { store } from '../lib/store.svelte';
  import Icon from './Icon.svelte';
  import PlanRow from './PlanRow.svelte';

  let { examId }: { examId: string } = $props();

  $effect(() => clock.use());
  const todayKey = $derived(dateKey(clock.now));
  const plans = $derived(store.plans.filter((p) => p.examId === examId));
  const next = $derived(upcoming(plans, todayKey, 3));
</script>

<section class="card plans" aria-label="Study plan">
  <div class="head">
    <h2 class="m0">Study plan</h2>
    <span class="acts">
      <a class="btn ghost small" href="#/calendar?exam={examId}"><Icon name="calendar" size={17} /> Calendar</a>
      <a class="btn small" href="#/plan/new?exam={examId}"><Icon name="plus" size={17} /> Study time</a>
    </span>
  </div>
  {#each next as x (x.plan.id + x.date)}
    <PlanRow plan={x.plan} date={x.date} showExam={false} showDay />
  {:else}
    <p class="small muted m0">
      {plans.length ? 'Nothing planned in the next two months.' : 'Plan when you will study, once or every week, and add it to Google Calendar.'}
    </p>
  {/each}
</section>

<style>
  .plans {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }

  .acts {
    display: flex;
    gap: 6px;
  }
</style>
