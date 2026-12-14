<script lang="ts">
  // Add a video course to an exam (?exam=), with its themes if you like; or edit one (id).
  import { untrack } from 'svelte';
  import Icon from '../components/Icon.svelte';
  import TopBar from '../components/TopBar.svelte';
  import { COURSE_TITLE_MAX, THEME_TITLE_MAX, courseTitleFromUrl, parseLines, udemyCourseNumber, videoSite } from '../lib/courses';
  import { cleanUrl, isWebUrl } from '../lib/links';
  import { router } from '../lib/router.svelte';
  import { store } from '../lib/store.svelte';
  import { toasts } from '../lib/toast.svelte';
  import type { Course } from '../lib/types';
  import { newId, nowIso, plural } from '../lib/util';

  let { id }: { id?: string } = $props();

  const { original, examId } = untrack(() => {
    const original = id ? store.coursesById.get(id) : undefined;
    return { original, examId: original?.examId ?? router.route.query.get('exam') ?? '' };
  });
  const exam = store.exam(examId);

  let title = $state(original?.title ?? '');
  let url = $state(original?.url ?? '');
  let themesText = $state('');
  let error = $state('');
  let busy = $state(false);

  const cleaned = $derived(cleanUrl(url));
  const site = $derived(isWebUrl(cleaned) ? videoSite(cleaned) : null);
  const themeNames = $derived(parseLines(themesText, THEME_TITLE_MAX));

  /** A Udemy course's address gives a first guess at its name. */
  function guessTitle() {
    if (title.trim()) return;
    const guess = courseTitleFromUrl(cleanUrl(url));
    if (guess) title = guess;
  }

  async function paste() {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        url = text.trim();
        guessTitle();
      }
    } catch {
      toasts.show('Pasting was blocked. Long-press the box and choose Paste.', 'error');
    }
  }

  function back() {
    if (history.length > 1) history.back();
    else router.go(original ? `/course/${original.id}` : `/exam/${examId}`);
  }

  async function save(e: Event) {
    e.preventDefault();
    error = '';
    if (busy) return;
    const name = title.trim().slice(0, COURSE_TITLE_MAX);
    if (!name) return void (error = 'Name the course, e.g. “Marketing Cloud Next Consultant (Udemy)”.');
    if (url.trim() && !isWebUrl(cleaned)) return void (error = 'That link isn’t a web address. Copy it from your browser (it starts with https://), or leave it empty.');
    busy = true;
    try {
      const now = nowIso();
      const link = url.trim() ? cleaned : '';
      if (original) {
        await store.saveCourse({ ...original, title: name, url: link });
        toasts.show('Course saved.');
        back();
        return;
      }
      const siblings = store.coursesOf(examId);
      const course: Course = { id: newId(), createdAt: now, updatedAt: now, examId, title: name, url: link, order: siblings.length ? Math.max(...siblings.map((c) => c.order)) + 1 : 0 };
      await store.saveCourse(course);
      if (themeNames.length) {
        await store.saveThemes(themeNames.map((t, i) => ({ id: newId(), createdAt: now, updatedAt: now, examId, courseId: course.id, title: t, order: i })));
      }
      toasts.show('Course added.');
      router.go(`/course/${course.id}`, true);
    } finally {
      busy = false;
    }
  }

  async function remove() {
    if (!original) return;
    const videos = store.videosOf(original.id).length;
    const what = videos ? ` with its ${plural(videos, 'video')}, themes and your notes on them` : ' and your notes on it';
    if (!confirm(`Delete the course “${original.title}”${what}?`)) return;
    await store.deleteCourse(original);
    toasts.show('Course deleted.');
    router.go(`/exam/${examId}`, true);
  }
</script>

<TopBar title={original ? 'Edit course' : 'Add a video course'} sub={exam?.name}>
  {#snippet actions()}
    <button type="button" class="btn ghost" onclick={back}>Cancel</button>
    <button type="submit" form="cform" class="btn primary save" disabled={busy}>Save</button>
  {/snippet}
</TopBar>

{#if !exam || (id && !original)}
  <div class="page-body"><div class="card empty">This course no longer exists.</div></div>
{:else}
  <form id="cform" class="page-body stack" novalidate onsubmit={save}>
    {#if !original}
      <p class="small muted m0">A course holds its videos in themes: course › themes › videos. Track where you are with each video and take notes on the course and on each video.</p>
    {/if}

    <label class="field">
      <span>Link to the course (optional)</span>
      <span class="row nowrap">
        <input
          type="text"
          inputmode="url"
          aria-label="Link to the course"
          autocapitalize="off"
          autocomplete="off"
          spellcheck="false"
          bind:value={url}
          onchange={guessTitle}
          placeholder="https://www.udemy.com/course/… or a YouTube playlist"
        />
        <button type="button" class="btn" onclick={paste}>Paste</button>
      </span>
      <span class="small muted">{site && site.site !== 'web' ? `${site.label} course. ` : ''}Videos without a link of their own open it.</span>
      {#if site?.site === 'udemy'}
        {#if udemyCourseNumber(cleaned)}
          <span class="small inapp"><Icon name="check" size={15} /> Opens in the Udemy app on iPad and iPhone.</span>
        {:else}
          <span class="small apptip">
            <strong>To open it in the Udemy app</strong> on iPad and iPhone, use the course’s link from <strong>My learning</strong> on udemy.com instead: press and hold the course there and choose Copy Link (on a computer, right-click it and copy the link), then paste it here. That link has the number the Udemy app needs.
          </span>
        {/if}
      {/if}
    </label>

    <label class="field">
      <span>Name</span>
      <input bind:value={title} maxlength={COURSE_TITLE_MAX} placeholder="e.g. Marketing Cloud Next Consultant (Udemy)" />
    </label>

    {#if !original}
      <label class="field">
        <span>Themes (optional)</span>
        <textarea bind:value={themesText} rows="5" placeholder={'Section 1: Introduction\nSection 2: Data Cloud\nSection 3: Segments'}></textarea>
        <span class="small muted">One per line, e.g. the course's sections. {themeNames.length ? `${plural(themeNames.length, 'theme')} will be added.` : 'You can add, rename and reorder themes later too.'}</span>
      </label>
    {/if}

    {#if error}<p class="error" role="alert">{error}</p>{/if}

    <div class="row">
      <button class="btn primary" disabled={busy}>{original ? 'Save' : 'Add course'}</button>
      {#if original}<button type="button" class="btn danger" onclick={remove}><Icon name="trash" /> Delete course</button>{/if}
    </div>
  </form>
{/if}

<style>
  .nowrap {
    flex-wrap: nowrap;
  }

  .save {
    border-radius: 999px;
  }

  .inapp {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--ok);
    font-weight: 600;
  }

  .apptip {
    padding: 10px 12px;
    border-radius: 10px;
    background: var(--surface-2);
    color: var(--text-2);
    line-height: 1.45;
  }
</style>
