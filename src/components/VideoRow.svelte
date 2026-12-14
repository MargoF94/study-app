<script lang="ts">
  // One video of a course: its status (tap to change it), its title (opens its page, with your
  // notes) and a button to watch it on YouTube, Udemy… (on iPhone and iPad, Udemy videos open in
  // the Udemy app once the course has its link from My learning). Opening a video you haven't
  // started marks it In progress.
  import { statusOf, udemyAppLink, videoSite, videoTitle } from '../lib/courses';
  import { isWebUrl } from '../lib/links';
  import { store } from '../lib/store.svelte';
  import type { Video } from '../lib/types';
  import { isAppleMobile } from '../lib/util';
  import Icon from './Icon.svelte';
  import StatusPick from './StatusPick.svelte';

  let { video, courseUrl = '' }: { video: Video; courseUrl?: string } = $props();
  const apple = isAppleMobile();

  const title = $derived(videoTitle(video));
  // A video without a link of its own opens the course.
  const openUrl = $derived(isWebUrl(video.url) ? video.url : isWebUrl(courseUrl) ? courseUrl : '');
  const appUrl = $derived(apple ? udemyAppLink(openUrl, courseUrl) : null);
  const where = $derived(appUrl ? 'in the Udemy app' : `on ${videoSite(openUrl).label || 'the website'}`);
  const notes = $derived(store.hasCourseNote(video.id));

  function opened() {
    if (statusOf(video) === 'todo') void store.setVideoStatus(video, 'doing');
  }
</script>

<div class="vrow s-{statusOf(video)}">
  <span class="pickcell"><StatusPick {video} label={title} /></span>
  <a class="vmain" href="#/video/{video.id}">
    <span class="vtitle">{title}</span>
    {#if notes}<span class="vnote"><Icon name="note" size={14} /> Notes</span>{/if}
  </a>
  {#if openUrl}
    <a class="btn ghost icon ext" href={appUrl ?? openUrl} target={appUrl ? undefined : '_blank'} rel={appUrl ? undefined : 'noopener noreferrer'} onclick={opened} aria-label="Watch {title} {where}" title="Watch {where}"><Icon name="external" size={18} /></a>
  {/if}
</div>

<style>
  .vrow {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 48px;
    padding: 4px 4px 4px 12px;
  }

  .vrow + :global(.vrow) {
    border-top: 1px solid var(--surface-2);
  }

  .vmain {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    padding: 6px 0;
    color: var(--text);
    text-decoration: none;
  }

  .vmain:hover .vtitle {
    text-decoration: underline;
  }

  .vtitle {
    font-weight: 550;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }

  .vnote {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    font-size: 0.75rem;
    color: var(--text-2);
  }

  .s-done .vtitle,
  .s-skip .vtitle {
    color: var(--text-2);
  }

  .s-skip .vtitle {
    text-decoration: line-through;
  }

  .btn.icon {
    flex: none;
    color: var(--text-2);
  }

  .pickcell {
    flex: none;
    display: flex;
  }

  /* Phones: the title gets the whole width, its status under it. */
  @media (max-width: 520px) {
    .vrow {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      grid-template-areas: 'main ext' 'pick ext';
      column-gap: 4px;
      row-gap: 0;
      padding: 6px 4px 8px 12px;
    }

    .vmain {
      grid-area: main;
      padding: 2px 0 6px;
    }

    .pickcell {
      grid-area: pick;
    }

    .ext {
      grid-area: ext;
      align-self: center;
    }
  }
</style>
