<script lang="ts">
  // One video of a course: watch it (YouTube plays here; Udemy and other sites open in a new
  // tab, and on iPhone and iPad Udemy opens in the Udemy app once the course has its link from
  // My learning), say where you are with it, and take notes on it: typed, and by hand (Write).
  // Watching a video you haven't started marks it In progress.
  import Icon from '../components/Icon.svelte';
  import InkToolbar from '../components/InkToolbar.svelte';
  import NotesBox from '../components/NotesBox.svelte';
  import TopBar from '../components/TopBar.svelte';
  import YouTubePlayer from '../components/YouTubePlayer.svelte';
  import { VIDEO_STATUSES, courseOutline, statusOf, udemyAppLink, videoSite, videoTitle, youtubeEmbed } from '../lib/courses';
  import { isWebUrl } from '../lib/links';
  import { router } from '../lib/router.svelte';
  import { store } from '../lib/store.svelte';
  import type { VideoStatus } from '../lib/types';
  import { ui } from '../lib/ui.svelte';
  import { isAppleMobile } from '../lib/util';

  let { id }: { id: string } = $props();
  const apple = isAppleMobile();

  const video = $derived(store.videosById.get(id));
  const course = $derived(video ? store.coursesById.get(video.courseId) : undefined);
  const theme = $derived(video ? store.themesById.get(video.themeId) : undefined);
  /** The course's videos in order, for Previous and Next. */
  const list = $derived(course ? courseOutline(store.themesOf(course.id), store.videosOf(course.id)).flatMap((x) => x.videos) : []);
  const at = $derived(list.findIndex((v) => v.id === id));
  const prev = $derived(at > 0 ? list[at - 1] : undefined);
  const next = $derived(at >= 0 && at < list.length - 1 ? list[at + 1] : undefined);
  const inTheme = $derived(video ? list.filter((v) => v.themeId === video.themeId) : []);
  const title = $derived(video ? videoTitle(video) : '');
  const status = $derived(video ? statusOf(video) : 'todo');
  const embed = $derived(!!video && !!youtubeEmbed(video.url));
  // A video without a link of its own opens the course.
  const ownLink = $derived(!!video && isWebUrl(video.url));
  const openUrl = $derived(ownLink ? video!.url : course && isWebUrl(course.url) ? course.url : '');
  const site = $derived(videoSite(openUrl));
  /** On iPhone and iPad, a Udemy video opens in the Udemy app when Udemy's number for the course is known. */
  const appUrl = $derived(apple && course ? udemyAppLink(openUrl, course.url) : null);

  // Undo starts afresh here.
  ui.clearHistory();

  function setStatus(s: VideoStatus) {
    if (video) void store.setVideoStatus(video, s);
  }

  function started() {
    if (video && statusOf(video) === 'todo') setStatus('doing');
  }

  async function doneThenNext() {
    if (!video) return;
    await store.setVideoStatus(video, 'done');
    if (next) router.go(`/video/${next.id}`);
  }
</script>

<TopBar back={video ? `#/course/${video.courseId}` : '#/'} backLabel="Course" title={course?.title ?? 'Video'} sub={theme?.title}>
  {#snippet actions()}
    {#if video}
      <button type="button" class="btn ghost write" class:on={ui.writing} aria-pressed={ui.writing} onclick={() => (ui.writing = !ui.writing)} title="Write notes by hand">
        <Icon name="pen" /><span class="wl">Write</span>
      </button>
      <a class="btn ghost icon" href="#/video/{id}/edit" aria-label="Edit the video" title="Edit the video"><Icon name="edit" /></a>
    {/if}
  {/snippet}
</TopBar>

{#if !video || !course}
  <div class="page-body"><div class="card empty">This video was deleted.</div></div>
{:else}
  {#if ui.writing}
    <div class="toolbar-wrap"><InkToolbar /></div>
  {/if}

  <div class="page-body stack">
    <div class="vhead">
      <p class="crumb small muted m0">
        {theme?.title ?? 'Not in a theme'}{inTheme.length > 1 ? ` · video ${inTheme.findIndex((v) => v.id === id) + 1} of ${inTheme.length}` : ''}
      </p>
      <h1 class="m0">{title}</h1>
    </div>

    {#if embed}
      <YouTubePlayer url={video.url} {title} onplay={started} />
    {/if}

    {#if appUrl}
      <div class="watchapp">
        <a class="btn watch primary" href={appUrl} onclick={started}>
          <Icon name="external" size={18} />
          {ownLink ? 'Watch in the Udemy app' : 'Open the course in the Udemy app'}
        </a>
        <a class="small" href={openUrl} target="_blank" rel="noopener noreferrer" onclick={started}>Or on {site.host}</a>
      </div>
    {:else if openUrl}
      <a class="btn watch" class:primary={!embed} href={openUrl} target="_blank" rel="noopener noreferrer" onclick={started}>
        <Icon name="external" size={18} />
        {embed ? 'Open in YouTube' : ownLink ? `Watch on ${site.label || 'the website'}` : `Open the course on ${site.label || 'its website'}`}
      </a>
      {#if apple && site.site === 'udemy'}
        <p class="small muted m0">To watch it in the Udemy app instead, <a href="#/course/{course.id}/edit">add the course’s link from My learning</a>.</p>
      {/if}
    {:else}
      <p class="small muted m0">This video has no link. Add one with <span class="ico"><Icon name="edit" size={14} /></span> Edit.</p>
    {/if}

    <div class="field">
      <span id="st-label">Where you are with it</span>
      <div class="statuses" role="radiogroup" aria-labelledby="st-label">
        {#each VIDEO_STATUSES as s (s.key)}
          <button type="button" role="radio" aria-checked={status === s.key} class="st s-{s.key}" class:on={status === s.key} onclick={() => setStatus(s.key)}>
            {#if status === s.key}<Icon name="check" size={15} />{/if}{s.label}
          </button>
        {/each}
      </div>
    </div>

    <section class="card stack notes">
      <h2 class="m0">Your notes</h2>
      <NotesBox
        id={video.id}
        note={store.courseNotes.get(video.id)}
        what="this video"
        save={(patch) => void store.saveCourseNote('video', { id: video.id, examId: video.examId, courseId: video.courseId }, patch)}
      />
    </section>

    <nav class="pn" aria-label="Other videos">
      {#if prev}
        <a class="btn" href="#/video/{prev.id}" title={videoTitle(prev)}><Icon name="back" size={18} /> Previous</a>
      {:else}
        <span></span>
      {/if}
      {#if next && status !== 'done'}
        <button type="button" class="btn primary" onclick={doneThenNext}><Icon name="check" size={18} /> Done · next video</button>
      {:else if next}
        <a class="btn primary" href="#/video/{next.id}" title={videoTitle(next)}>Next video <Icon name="next" size={18} /></a>
      {:else if status !== 'done'}
        <button type="button" class="btn primary" onclick={() => setStatus('done')}><Icon name="check" size={18} /> Mark as done</button>
      {:else}
        <a class="btn" href="#/course/{course.id}">Back to the course</a>
      {/if}
    </nav>
  </div>
{/if}

<style>
  .ico {
    display: inline-block;
    vertical-align: -0.12em;
  }

  .vhead h1 {
    font-size: 1.35rem;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }

  .crumb {
    overflow-wrap: anywhere;
  }

  .watchapp {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 16px;
  }

  .watch {
    align-self: flex-start;
    max-width: 100%;
    white-space: normal;
    text-align: left;
  }

  .statuses {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .st {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 38px;
    padding: 0 14px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--surface);
    color: var(--text-2);
    font-weight: 600;
    font-size: 0.9rem;
  }

  .st:hover {
    background: var(--surface-2);
  }

  .st.on {
    border-color: transparent;
    background: var(--surface-2);
    color: var(--text);
  }

  .st.on.s-doing {
    background: color-mix(in srgb, var(--warn) 17%, var(--surface));
    color: var(--warn);
  }

  .st.on.s-done {
    background: var(--ok-soft);
    color: var(--ok);
  }

  .st.on.s-again {
    background: color-mix(in srgb, var(--cat-5) 15%, var(--surface));
    color: var(--cat-5);
  }

  .notes h2 {
    font-size: 1.05rem;
  }

  .pn {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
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
