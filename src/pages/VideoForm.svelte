<script lang="ts">
  // Add videos to a course (?course=&theme=): one, or several at once (one per line: a title, a
  // link, or both); or edit one (id): its title, link, theme, place in the theme and status.
  // YouTube videos without a title get theirs from YouTube when it can be reached.
  import { untrack } from 'svelte';
  import Icon from '../components/Icon.svelte';
  import TopBar from '../components/TopBar.svelte';
  import {
    MAX_PASTED,
    THEME_TITLE_MAX,
    VIDEO_STATUSES,
    VIDEO_TITLE_MAX,
    fetchYouTubeTitle,
    parseVideoLines,
    placeVideo,
    statusOf,
    udemyCourseNumber,
    videoSite,
    videoTitle,
    youtubeId,
  } from '../lib/courses';
  import { cleanUrl, isWebUrl } from '../lib/links';
  import { router } from '../lib/router.svelte';
  import { store } from '../lib/store.svelte';
  import { toasts } from '../lib/toast.svelte';
  import type { Video, VideoStatus } from '../lib/types';
  import { newId, nowIso, plural } from '../lib/util';

  let { id }: { id?: string } = $props();

  const { original, courseId, presetTheme } = untrack(() => {
    const original = id ? store.videosById.get(id) : undefined;
    const q = router.route.query;
    return { original, courseId: original?.courseId ?? q.get('course') ?? '', presetTheme: original?.themeId ?? q.get('theme') ?? '' };
  });
  const course = store.coursesById.get(courseId);
  const themes = $derived(store.themesOf(courseId));

  const NEW_THEME = '+new';
  // Where it goes in its theme (when editing): where it is, first, or after another video.
  const KEEP = '';
  const FIRST = '+first';

  let mode = $state<'one' | 'many'>('one');
  let url = $state(original?.url ?? '');
  let title = $state(original?.title ?? '');
  let many = $state('');
  let theme = $state(
    untrack(() => {
      const list = store.themesOf(courseId);
      return list.some((t) => t.id === presetTheme) ? presetTheme : (list[0]?.id ?? NEW_THEME);
    }),
  );
  let newThemeName = $state('');
  let place = $state(KEEP);
  let status = $state<VideoStatus>(original ? statusOf(original) : 'todo');
  let error = $state('');
  let busy = $state(false);
  /** A title filled in from YouTube. */
  let titleFrom = $state('');

  const single = $derived(!!original || mode === 'one');
  const cleaned = $derived(cleanUrl(url));
  const site = $derived(isWebUrl(cleaned) ? videoSite(cleaned) : null);
  const pasted = $derived(parseVideoLines(many));
  const tooMany = $derived(many.split(/\r?\n/).filter((l) => l.trim()).length > MAX_PASTED);
  const moved = $derived(!!original && theme !== original.themeId);
  /** The other videos in the chosen theme, in their order. */
  const themeVideos = $derived(theme === NEW_THEME ? [] : store.videosOf(courseId).filter((v) => v.themeId === theme && v.id !== original?.id));

  const linkHint = $derived.by(() => {
    if (!url.trim()) return 'On YouTube: Share › Copy link. On Udemy: the lecture’s address. Leave it empty to open the course instead.';
    if (!site) return 'That isn’t a web address yet.';
    if (site.site === 'youtube') return youtubeId(cleaned) ? 'YouTube video: it plays in the app, next to your notes.' : 'YouTube: opens in a new tab.';
    if (site.site === 'udemy')
      return udemyCourseNumber(cleaned) || udemyCourseNumber(course?.url ?? '')
        ? 'Udemy: opens in the Udemy app on iPad and iPhone, and in a new tab elsewhere.'
        : 'Udemy: opens in a new tab. To open it in the Udemy app on iPad and iPhone, give the course its link from My learning (edit the course).';
    return `${site.host}: opens in a new tab.`;
  });

  // A YouTube video's title, when you haven't typed one.
  let asked = '';
  $effect(() => {
    const u = cleaned;
    if (!single || !youtubeId(u) || u === asked || title.trim()) return;
    const timer = setTimeout(async () => {
      asked = u;
      const got = await fetchYouTubeTitle(u);
      if (got && !title.trim() && cleaned === u) {
        title = got;
        titleFrom = got;
      }
    }, 500);
    return () => clearTimeout(timer);
  });

  async function paste() {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) return;
      if (single) url = text.trim();
      else many = many.trim() ? `${many.replace(/\s+$/, '')}\n${text.trim()}` : text.trim();
    } catch {
      toasts.show('Pasting was blocked. Long-press the box and choose Paste.', 'error');
    }
  }

  function back() {
    if (history.length > 1) history.back();
    else router.go(`/course/${courseId}`);
  }

  /** Videos added without a title: their titles from YouTube, filled in as they come. */
  async function fillTitles(list: Video[]) {
    let found = false;
    let misses = 0;
    for (const v of list) {
      const t = await fetchYouTubeTitle(v.url);
      if (!t) {
        if (!found && ++misses >= 2) return; // YouTube can't be reached from here: stop asking
        continue;
      }
      found = true;
      const current = store.videosById.get(v.id);
      if (current && !current.title.trim()) await store.saveVideos([{ ...current, title: t }]);
    }
  }

  async function save(e: Event) {
    e.preventDefault();
    error = '';
    if (!course || busy) return;
    if (single) {
      if (!url.trim() && !title.trim()) return void (error = 'Enter the video’s link, its title, or both.');
      if (url.trim() && !isWebUrl(cleaned)) return void (error = 'That link isn’t a web address. Copy it from YouTube or Udemy (it starts with https://).');
    } else if (!pasted.length) return void (error = 'Paste or type the videos, one per line.');
    const themeName = newThemeName.trim().slice(0, THEME_TITLE_MAX);
    if (theme === NEW_THEME && !themeName) return void (error = 'Name the new theme, or choose another one.');

    busy = true;
    try {
      const now = nowIso();
      let themeId = theme;
      if (theme === NEW_THEME) {
        themeId = newId();
        const order = themes.length ? Math.max(...themes.map((t) => t.order)) + 1 : 0;
        await store.saveThemes([{ id: themeId, createdAt: now, updatedAt: now, examId: course.examId, courseId, title: themeName, order }]);
      }
      if (original) {
        const rec: Video = { ...original, title: title.trim().slice(0, VIDEO_TITLE_MAX), url: url.trim() ? cleaned : '', themeId, status };
        if (moved || place !== KEEP) {
          // Into another theme: at its end, unless you chose a place.
          const after = place === FIRST ? null : place === KEEP ? (themeVideos.at(-1)?.id ?? null) : place;
          await store.saveVideos(placeVideo(themeVideos, rec, after));
        } else {
          await store.saveVideos([rec]);
        }
        toasts.show('Video saved.');
      } else {
        const start = themeVideos.length ? Math.max(...themeVideos.map((v) => v.order)) + 1 : 0;
        const items = single ? [{ title: title.trim(), url: url.trim() ? cleaned : '' }] : pasted;
        const recs: Video[] = items.map((x, i) => ({
          id: newId(),
          createdAt: now,
          updatedAt: now,
          examId: course.examId,
          courseId,
          themeId,
          title: x.title.slice(0, VIDEO_TITLE_MAX),
          url: x.url,
          order: start + i,
          status: 'todo',
        }));
        await store.saveVideos(recs);
        void fillTitles(recs.filter((v) => !v.title && youtubeId(v.url)));
        toasts.show(recs.length === 1 ? 'Video added.' : `${recs.length} videos added.`);
      }
      back();
    } finally {
      busy = false;
    }
  }

  async function remove() {
    if (!original) return;
    const notes = store.hasCourseNote(original.id);
    if (!confirm(notes ? `Delete “${videoTitle(original)}” and your notes on it?` : `Delete “${videoTitle(original)}”?`)) return;
    await store.deleteVideo(original);
    toasts.show('Video deleted.');
    router.go(`/course/${courseId}`, true);
  }
</script>

<TopBar title={original ? 'Edit video' : 'Add videos'} sub={course?.title}>
  {#snippet actions()}
    <button type="button" class="btn ghost" onclick={back}>Cancel</button>
    <button type="submit" form="vform" class="btn primary save" disabled={busy}>Save</button>
  {/snippet}
</TopBar>

{#if !course || (id && !original)}
  <div class="page-body"><div class="card empty">This video no longer exists.</div></div>
{:else}
  <form id="vform" class="page-body stack" novalidate onsubmit={save}>
    {#if !original}
      <div class="segs" role="group" aria-label="Add">
        <button type="button" class:on={mode === 'one'} aria-pressed={mode === 'one'} onclick={() => (mode = 'one')}>One video</button>
        <button type="button" class:on={mode === 'many'} aria-pressed={mode === 'many'} onclick={() => (mode = 'many')}>Several at once</button>
      </div>
    {/if}

    {#if single}
      <label class="field">
        <span>Link</span>
        <span class="row nowrap">
          <input
            type="text"
            inputmode="url"
            aria-label="Link to the video"
            autocapitalize="off"
            autocomplete="off"
            spellcheck="false"
            bind:value={url}
            placeholder="https://youtu.be/… or a Udemy lecture"
          />
          <button type="button" class="btn" onclick={paste}>Paste</button>
        </span>
        <span class="small muted">{linkHint}</span>
      </label>

      <label class="field">
        <span>Title</span>
        <input bind:value={title} maxlength={VIDEO_TITLE_MAX} placeholder="e.g. 3. Data streams" />
        {#if titleFrom && title === titleFrom}<span class="small muted">From YouTube. Change it if you like.</span>{/if}
      </label>
    {:else}
      <div class="field">
        <span class="lrow"><label for="many">Videos, one per line</label><button type="button" class="btn small" onclick={paste}>Paste</button></span>
        <textarea id="many" bind:value={many} rows="8" placeholder={'1. Welcome to the course\n2. The exam https://youtu.be/…\nhttps://www.youtube.com/watch?v=…'}></textarea>
        <span class="small muted">Each line is one video: its title, its link, or both. YouTube videos without a title get theirs from YouTube.</span>
      </div>
      {#if pasted.length}
        <div class="card preview">
          <p class="small m0"><strong>{plural(pasted.length, 'video')}</strong> to add{pasted.some((x) => x.url) ? `, ${pasted.filter((x) => x.url).length} with a link` : ''}{tooMany ? ` (the first ${MAX_PASTED})` : ''}:</p>
          <ul class="plist">
            {#each pasted.slice(0, 6) as x, i (i)}
              <li><span class="pt">{x.title || videoTitle({ title: '', url: x.url })}</span>{#if x.url}<span class="pmeta small muted">· {videoSite(x.url).label}</span>{/if}</li>
            {/each}
          </ul>
          {#if pasted.length > 6}<p class="small muted m0">…and {plural(pasted.length - 6, 'more video')}</p>{/if}
        </div>
      {/if}
    {/if}

    <label class="field">
      <span>Theme</span>
      <select bind:value={theme} onchange={() => (place = KEEP)}>
        {#each themes as t (t.id)}
          <option value={t.id}>{t.title}</option>
        {/each}
        <option value={NEW_THEME}>New theme…</option>
      </select>
    </label>
    {#if theme === NEW_THEME}
      <label class="field">
        <span>Name of the new theme</span>
        <input bind:value={newThemeName} maxlength={THEME_TITLE_MAX} placeholder="e.g. Section 2: Data Cloud" />
      </label>
    {/if}

    {#if original}
      {#if themeVideos.length}
        <label class="field">
          <span>Place in the theme</span>
          <select bind:value={place}>
            <option value={KEEP}>{moved ? 'At the end' : 'Where it is'}</option>
            <option value={FIRST}>First</option>
            {#each themeVideos as v (v.id)}
              <option value={v.id}>After: {videoTitle(v)}</option>
            {/each}
          </select>
        </label>
      {/if}
      <label class="field">
        <span>Where you are with it</span>
        <select bind:value={status}>
          {#each VIDEO_STATUSES as s (s.key)}
            <option value={s.key}>{s.label}</option>
          {/each}
        </select>
      </label>
    {/if}

    {#if error}<p class="error" role="alert">{error}</p>{/if}

    <div class="row">
      <button class="btn primary" disabled={busy}>{original ? 'Save' : !single && pasted.length > 1 ? `Add ${pasted.length} videos` : 'Add video'}</button>
      {#if original}<button type="button" class="btn danger" onclick={remove}><Icon name="trash" /> Delete video</button>{/if}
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

  .segs {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 4px;
    padding: 4px;
    border-radius: 10px;
    background: var(--surface-2);
  }

  .segs button {
    min-height: 42px;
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

  .lrow {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--text-2);
  }

  .preview {
    padding: 10px 14px;
  }

  .plist {
    margin: 6px 0 4px;
    padding-left: 1.4em;
  }

  .plist li {
    overflow-wrap: anywhere;
  }

  .pmeta {
    margin-left: 0.4em;
  }
</style>
