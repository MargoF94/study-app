<script lang="ts">
  // A video course: how far you are and what's next, its themes with their videos (tap a video's
  // status to change it), and your notes on the whole course (Notes). Tap a theme's name to fold
  // it away; tap its pencil to rename, move or delete it.
  import { tick, untrack } from 'svelte';
  import Icon from '../components/Icon.svelte';
  import InkToolbar from '../components/InkToolbar.svelte';
  import NotesBox from '../components/NotesBox.svelte';
  import SiteBadge from '../components/SiteBadge.svelte';
  import TopBar from '../components/TopBar.svelte';
  import VideoRow from '../components/VideoRow.svelte';
  import {
    THEME_TITLE_MAX,
    courseOutline,
    courseProgress,
    courseSite,
    nextVideo,
    progressText,
    statusOf,
    udemyAppLink,
    udemyCourseNumber,
    videoSite,
    videoTitle,
  } from '../lib/courses';
  import { isWebUrl } from '../lib/links';
  import { router } from '../lib/router.svelte';
  import { store } from '../lib/store.svelte';
  import { toasts } from '../lib/toast.svelte';
  import type { CourseTheme } from '../lib/types';
  import { ui } from '../lib/ui.svelte';
  import { isAppleMobile, loadPref, newId, plural, savePref } from '../lib/util';

  let { id }: { id: string } = $props();
  const apple = isAppleMobile();

  const course = $derived(store.coursesById.get(id));
  const exam = $derived(course ? store.exam(course.examId) : undefined);
  const themes = $derived(store.themesOf(id));
  const outline = $derived(courseOutline(themes, store.videosOf(id)));
  const videos = $derived(outline.flatMap((x) => x.videos));
  const p = $derived(courseProgress(videos));
  const next = $derived(nextVideo(videos));
  const tab = $derived(router.route.query.get('tab') === 'notes' ? 'notes' : 'videos');
  const site = $derived(course ? courseSite(course, videos) : 'web');
  /** On iPhone and iPad, Udemy courses open in the Udemy app once the course has its link from My learning. */
  const appUrl = $derived(apple && course ? udemyAppLink(course.url) : null);
  const appHint = $derived(apple && !!course && site === 'udemy' && !udemyCourseNumber(course.url));

  // Undo starts afresh here.
  ui.clearHistory();

  function showTab(t: 'videos' | 'notes') {
    router.setQuery({ tab: t === 'notes' ? 'notes' : undefined });
  }

  const nextLabel = $derived.by(() => {
    if (!next) return '';
    const s = statusOf(next);
    return s === 'doing' ? 'Continue' : s === 'again' ? 'Watch again' : p.done + p.doing + p.again > 0 ? 'Next' : 'Start';
  });

  // Themes folded away, remembered on this device. (The page is made again for another course.)
  const FOLD_KEY = untrack(() => `course-folded:${id}`);
  let folded = $state<string[]>(loadPref<string[]>(FOLD_KEY, []));
  function toggleFold(t: CourseTheme) {
    folded = folded.includes(t.id) ? folded.filter((x) => x !== t.id) : [...folded, t.id];
    savePref(FOLD_KEY, folded);
  }

  // Naming: a theme being renamed (its id), or a new one.
  const NEW = 'new';
  let editing = $state<string | null>(null);
  let draft = $state('');
  let blurTimer: ReturnType<typeof setTimeout> | undefined;
  /** Moving a theme moves its name box on the page, which takes the cursor out of it. */
  let moving = false;

  async function startEdit(t: CourseTheme | null) {
    if (editing) await commit(); // finish the one being named first
    editing = t ? t.id : NEW;
    draft = t ? t.title : '';
  }

  async function commit() {
    clearTimeout(blurTimer);
    const which = editing;
    const title = draft.trim().slice(0, THEME_TITLE_MAX);
    editing = null;
    if (!which || !title || !course) return; // an empty name keeps the old one (or adds nothing)
    if (which === NEW) {
      const order = themes.length ? Math.max(...themes.map((t) => t.order)) + 1 : 0;
      await store.saveThemes([{ id: newId(), createdAt: '', updatedAt: '', examId: course.examId, courseId: course.id, title, order }]);
    } else {
      const t = themes.find((x) => x.id === which);
      if (t && t.title !== title) await store.saveThemes([{ ...t, title }]);
    }
  }

  function cancel() {
    clearTimeout(blurTimer);
    editing = null;
  }

  // Leaving the box saves the name, unless a button beside it was tapped (it acts instead).
  function onblur() {
    if (moving) return;
    blurTimer = setTimeout(() => void commit(), 200);
  }

  function onkey(e: KeyboardEvent) {
    if (e.isComposing || e.keyCode === 229) return; // Return that picks a Japanese conversion
    if (e.key === 'Enter') {
      e.preventDefault();
      void commit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancel();
    }
  }

  /** Buttons beside the name box keep the keyboard up (the box doesn't lose focus). */
  const keepFocus = (e: MouseEvent) => e.preventDefault();

  function focusSelect(el: HTMLInputElement) {
    el.focus();
    el.select();
  }

  async function move(t: CourseTheme, by: -1 | 1) {
    clearTimeout(blurTimer);
    const list = [...themes];
    const i = list.findIndex((x) => x.id === t.id);
    const j = i + by;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    const title = draft.trim().slice(0, THEME_TITLE_MAX) || t.title;
    moving = true;
    try {
      // Numbered again from 0: two devices may have given themes the same place.
      await store.saveThemes(list.map((x, k) => ({ ...x, order: k, ...(x.id === t.id ? { title } : {}) })));
      await tick();
    } finally {
      moving = false;
    }
    document.querySelector<HTMLInputElement>('#themes .tedit input')?.focus(); // keep naming it
  }

  async function removeTheme(t: CourseTheme) {
    const n = videos.filter((v) => v.themeId === t.id).length;
    const ok = confirm(n ? `Delete the theme “${t.title}” with its ${plural(n, 'video')} and your notes on them?` : `Delete the theme “${t.title}”?`);
    clearTimeout(blurTimer);
    if (!ok) return;
    editing = null;
    await store.deleteTheme(t);
    toasts.show('Theme deleted.');
  }
</script>

{#snippet nameBox(t: CourseTheme | null, i: number)}
  <div class="tedit">
    <div class="erow">
      <input
        bind:value={draft}
        use:focusSelect
        maxlength={THEME_TITLE_MAX}
        enterkeyhint="done"
        placeholder="Theme, e.g. Section 1: Introduction"
        aria-label={t ? `New name for the theme ${t.title}` : 'Name of the new theme'}
        onkeydown={onkey}
        {onblur}
      />
      <span class="ebtns">
        <button type="button" class="btn primary small" onmousedown={keepFocus} onclick={commit}>{t ? 'Done' : 'Add theme'}</button>
        <button type="button" class="btn ghost small" onmousedown={keepFocus} onclick={cancel}>Cancel</button>
      </span>
    </div>
    {#if t}
      <div class="erow more">
        <button type="button" class="btn ghost small" disabled={i === 0} onmousedown={keepFocus} onclick={() => move(t, -1)}><Icon name="up" size={16} /> Move up</button>
        <button type="button" class="btn ghost small" disabled={i === themes.length - 1} onmousedown={keepFocus} onclick={() => move(t, 1)}><Icon name="down" size={16} /> Move down</button>
        <button type="button" class="btn ghost small danger" onmousedown={keepFocus} onclick={() => removeTheme(t)}><Icon name="trash" size={16} /> Delete theme</button>
      </div>
    {/if}
  </div>
{/snippet}

<TopBar back={course ? `#/exam/${course.examId}` : '#/'} backLabel="Exam" title="Video course" sub={exam?.name}>
  {#snippet actions()}
    {#if course && tab === 'notes'}
      <button type="button" class="btn ghost write" class:on={ui.writing} aria-pressed={ui.writing} onclick={() => (ui.writing = !ui.writing)} title="Write notes by hand">
        <Icon name="pen" /><span class="wl">Write</span>
      </button>
    {/if}
    {#if course}
      <a class="btn ghost icon" href="#/course/{id}/edit" aria-label="Edit the course" title="Edit the course"><Icon name="edit" /></a>
    {/if}
  {/snippet}
</TopBar>

{#if !course}
  <div class="page-body"><div class="card empty">This course was deleted.</div></div>
{:else}
  {#if ui.writing}
    <div class="toolbar-wrap"><InkToolbar /></div>
  {/if}

  <div class="page-body stack">
    <div class="chead">
      <SiteBadge {site} size={46} />
      <div class="ctext">
        <h1 class="m0">{course.title}</h1>
        {#if appUrl}
          <span class="opens">
            <a class="small" href={appUrl}>Open in the Udemy app <Icon name="external" size={14} /></a>
            <a class="small" href={course.url} target="_blank" rel="noopener noreferrer">or on {videoSite(course.url).host}</a>
          </span>
        {:else if isWebUrl(course.url)}
          <a class="small" href={course.url} target="_blank" rel="noopener noreferrer">Open the course <Icon name="external" size={14} /></a>
        {/if}
        {#if appHint}
          <span class="small muted">To open its videos in the Udemy app, <a href="#/course/{id}/edit">add its link from My learning</a>.</span>
        {/if}
      </div>
    </div>

    <div class="segs" role="group" aria-label="Show">
      <button type="button" class:on={tab === 'videos'} aria-pressed={tab === 'videos'} onclick={() => showTab('videos')}>Videos <span class="cnt">{p.total}</span></button>
      <button type="button" class:on={tab === 'notes'} aria-pressed={tab === 'notes'} onclick={() => showTab('notes')}>
        Notes on the course{#if store.hasCourseNote(id)}<span class="has" aria-label="(has notes)"></span>{/if}
      </button>
    </div>

    {#if tab === 'notes'}
      <section class="card">
        <NotesBox
          id={course.id}
          note={store.courseNotes.get(course.id)}
          what="this course"
          save={(patch) => void store.saveCourseNote('course', { id: course.id, examId: course.examId, courseId: course.id }, patch)}
        />
      </section>
      <p class="small muted m0">Notes on one video are on its page: tap the video's title.</p>
    {:else}
      <section class="card prog">
        {#if p.total}
          <div class="pline">
            <span class="bar" aria-hidden="true"><span style:width="{p.pct}%"></span></span>
            <strong>{p.pct}%</strong>
          </div>
          <p class="m0 small muted">{progressText(p)}</p>
          {#if next}
            <a class="btn primary go" href="#/video/{next.id}"><Icon name="play" filled size={16} /> <span class="gol">{nextLabel}: {videoTitle(next)}</span></a>
          {:else}
            <p class="m0 small done"><Icon name="check" size={16} /> You've finished every video.</p>
          {/if}
        {:else}
          <p class="m0 small muted">
            {themes.length ? 'Add videos to a theme with its + button.' : 'Add the course’s themes (its sections) with New theme, then the videos in each.'}
          </p>
        {/if}
      </section>

      <section class="card themes" id="themes">
        <div class="head">
          <h2 class="m0">Themes</h2>
          <button type="button" class="btn small" disabled={editing === NEW} onclick={() => startEdit(null)}><Icon name="folderPlus" size={17} /> New theme</button>
        </div>

        {#each outline as part, i (part.theme?.id ?? '')}
          {@const t = part.theme}
          {@const tp = courseProgress(part.videos)}
          {@const isFolded = !!t && folded.includes(t.id)}
          <div class="tblock">
            {#if t && editing === t.id}
              {@render nameBox(t, i)}
            {:else}
              <div class="thead">
                {#if t}
                  <button type="button" class="tname" aria-expanded={!isFolded} onclick={() => toggleFold(t)} title={isFolded ? 'Show its videos' : 'Hide its videos'}>
                    <span class="chev" class:shut={isFolded}><Icon name="down" size={17} /></span>
                    <span class="ttitle">{t.title}</span>
                    <span class="tcount" class:all={tp.counted > 0 && tp.done === tp.counted} aria-label="{tp.done} of {tp.counted} done">{tp.done}/{tp.counted}</span>
                  </button>
                  <button type="button" class="btn ghost icon" aria-label="Rename, move or delete the theme {t.title}" title="Rename, move or delete" onclick={() => startEdit(t)}><Icon name="edit" size={18} /></button>
                  <a class="btn ghost icon" href="#/video/new?course={id}&theme={t.id}" aria-label="Add videos to {t.title}" title="Add videos to this theme"><Icon name="plus" size={19} /></a>
                {:else}
                  <span class="tname lost">Not in a theme <span class="small muted">(its theme was deleted: edit a video to move it)</span></span>
                {/if}
              </div>
            {/if}
            {#if !isFolded}
              <div class="vlist">
                {#each part.videos as v (v.id)}
                  <VideoRow video={v} courseUrl={course.url} />
                {:else}
                  {#if t}
                    <p class="small muted pad m0">No videos yet. <a href="#/video/new?course={id}&theme={t.id}">Add videos</a></p>
                  {/if}
                {/each}
              </div>
            {/if}
          </div>
        {/each}

        {#if editing === NEW}
          <div class="tblock">{@render nameBox(null, -1)}</div>
        {:else if !outline.length}
          <p class="small muted pad m0">No themes yet. Tap New theme to add the first, e.g. “Section 1: Introduction”.</p>
        {/if}
      </section>
      <p class="small muted m0">Tap a video's status to change it, its title for its page and your notes on it, or <span class="ico"><Icon name="external" size={13} /></span> to watch it {appUrl ? 'in the Udemy app' : site === 'youtube' ? 'on YouTube' : site === 'udemy' ? 'on Udemy' : 'on its website'}.</p>
    {/if}
  </div>
{/if}

<style>
  .ico {
    display: inline-block;
    vertical-align: -0.12em;
  }

  .chead {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .ctext {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .ctext h1 {
    font-size: 1.4rem;
    line-height: 1.25;
    overflow-wrap: anywhere;
  }

  .opens {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 12px;
  }

  .ctext > a,
  .opens a {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    width: fit-content;
  }

  .segs {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 4px;
    padding: 4px;
    border-radius: 10px;
    background: var(--surface-2);
  }

  .segs button {
    min-height: 40px;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: var(--text-2);
    font-weight: 600;
    font-size: 0.9rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
  }

  .segs button.on {
    background: var(--surface);
    color: var(--text);
    box-shadow: 0 1px 2px rgb(20 26 32 / 0.15);
  }

  .cnt {
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--text-2);
  }

  .has {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--accent);
  }

  .prog {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .pline {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .pline .bar {
    flex: 1;
    height: 8px;
    border-radius: 4px;
    background: var(--surface-2);
    overflow: hidden;
  }

  .pline .bar span {
    display: block;
    height: 100%;
    background: var(--ok);
  }

  .go {
    justify-content: flex-start;
    max-width: 100%;
    margin-top: 2px;
  }

  .gol {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .done {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--ok);
    font-weight: 600;
  }

  .themes {
    padding: 0 0 6px;
    overflow: hidden;
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 12px 12px 8px 16px;
  }

  .tblock {
    border-top: 1px solid var(--surface-2);
    padding-bottom: 2px;
  }

  .thead {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 4px 8px 0 6px;
  }

  .tname {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 44px;
    padding: 4px 8px 4px 4px;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--text);
    font-size: 1rem;
    font-weight: 650;
    text-align: left;
  }

  button.tname:hover {
    background: var(--surface-2);
  }

  .tname.lost {
    display: block;
    padding-left: 10px;
    color: var(--text-2);
  }

  .chev {
    flex: none;
    display: inline-flex;
    color: var(--text-2);
    transition: rotate 0.15s;
  }

  .chev.shut {
    rotate: -90deg;
  }

  .ttitle {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .tcount {
    flex: none;
    min-width: 34px;
    height: 22px;
    padding: 0 7px;
    border-radius: 999px;
    background: var(--surface-2);
    color: var(--text-2);
    font-size: 0.75rem;
    font-weight: 650;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .tcount.all {
    background: var(--ok-soft);
    color: var(--ok);
  }

  .vlist {
    margin-left: 22px;
    margin-bottom: 6px;
    border-left: 2px solid var(--accent-soft);
  }

  .pad {
    padding: 4px 12px 10px;
  }

  .tedit {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px 12px 8px 16px;
  }

  .erow {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .erow input {
    flex: 1 1 200px;
    font-weight: 600;
  }

  .ebtns {
    display: flex;
    gap: 6px;
  }

  .more .btn:not(.danger) {
    color: var(--text-2);
  }

  .toolbar-wrap {
    position: sticky;
    top: calc(57px + env(safe-area-inset-top));
    z-index: 25;
    padding: 8px 8px 0;
  }

  .write {
    padding: 0 10px;
    color: var(--accent);
    border-radius: 999px;
  }

  .write.on {
    background: var(--accent);
    color: var(--accent-contrast);
  }

  @media (max-width: 520px) {
    .wl {
      display: none;
    }
    .write {
      width: 40px;
      padding: 0;
    }
  }
</style>
