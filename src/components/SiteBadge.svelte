<script lang="ts">
  // Which site a course or video is on: YouTube, Udemy, or another website.
  import type { VideoSiteKind } from '../lib/courses';
  import Icon from './Icon.svelte';

  let { site, size = 40 }: { site: VideoSiteKind; size?: number } = $props();
</script>

<span class="sbadge k-{site}" style:width="{size}px" style:height="{size}px" style:font-size="{Math.round(size / 4)}px" aria-hidden="true">
  {#if site === 'youtube'}
    <Icon name="play" filled size={Math.round(size * 0.48)} />
  {:else if site === 'udemy'}
    UDEMY
  {:else}
    <Icon name="video" size={Math.round(size * 0.52)} />
  {/if}
</span>

<style>
  .sbadge {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 10px;
    font-weight: 800;
    letter-spacing: 0.02em;
    color: #fff;
    background: #3d5467;
  }

  .k-youtube {
    background: #b3261e;
  }

  .k-udemy {
    background: #5b3d87;
  }
</style>
