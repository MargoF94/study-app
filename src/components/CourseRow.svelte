<script lang="ts">
  // A video course in the exam's links: how far you are, and what's next. Opens the course.
  import { courseOutline, courseProgress, courseSite, nextVideo, progressText, videoTitle } from '../lib/courses';
  import { store } from '../lib/store.svelte';
  import type { Course } from '../lib/types';
  import Icon from './Icon.svelte';
  import SiteBadge from './SiteBadge.svelte';

  let { course }: { course: Course } = $props();

  const videos = $derived(courseOutline(store.themesOf(course.id), store.videosOf(course.id)).flatMap((x) => x.videos));
  const p = $derived(courseProgress(videos));
  const next = $derived(nextVideo(videos));
</script>

<a class="crow" href="#/course/{course.id}">
  <SiteBadge site={courseSite(course, videos)} />
  <span class="text">
    <span class="title">{course.title}</span>
    <span class="meta">
      {#if p.total}<span class="bar" aria-hidden="true"><span style:width="{p.pct}%"></span></span>{/if}
      <span class="ptext">{progressText(p)}</span>
    </span>
    {#if next && p.done + p.doing + p.again > 0}<span class="next">Next: {videoTitle(next)}</span>{/if}
  </span>
  <Icon name="next" size={18} />
</a>

<style>
  .crow {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 12px 10px 16px;
    color: var(--text);
    text-decoration: none;
  }

  .crow:hover .title {
    text-decoration: underline;
  }

  .crow > :global(svg) {
    flex: none;
    color: var(--text-2);
  }

  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .title {
    font-weight: 600;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }

  .meta {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 0.8rem;
    color: var(--text-2);
  }

  .bar {
    flex: none;
    width: 64px;
    height: 6px;
    border-radius: 3px;
    background: var(--surface-2);
    overflow: hidden;
  }

  .bar span {
    display: block;
    height: 100%;
    background: var(--ok);
  }

  .ptext,
  .next {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .next {
    font-size: 0.8rem;
    color: var(--text-2);
  }
</style>
