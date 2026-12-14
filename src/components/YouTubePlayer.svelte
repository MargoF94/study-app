<script lang="ts">
  // A YouTube video played inside the app, so you can watch and take notes on the same screen.
  // Until you tap Play, only the video's picture is loaded; then YouTube's own player.
  import { youtubeEmbed, youtubeId } from '../lib/courses';
  import { toasts } from '../lib/toast.svelte';
  import Icon from './Icon.svelte';

  let { url, title, onplay }: { url: string; title: string; onplay?: () => void } = $props();

  const id = $derived(youtubeId(url));
  const src = $derived(youtubeEmbed(url));
  let playing = $state(false);
  let noPicture = $state(false);

  function play() {
    if (!navigator.onLine) return void toasts.show('You’re offline, so the video can’t play. Your notes still work.', 'error', 5000);
    playing = true;
    onplay?.();
  }
</script>

{#if src}
  <div class="player">
    {#if playing}
      <iframe
        {src}
        {title}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowfullscreen
        referrerpolicy="strict-origin-when-cross-origin"
      ></iframe>
    {:else}
      <button type="button" class="facade" onclick={play} aria-label="Play {title} here">
        {#if id && !noPicture}
          <img src="https://i.ytimg.com/vi/{id}/hqdefault.jpg" alt="" referrerpolicy="no-referrer" onerror={() => (noPicture = true)} />
        {/if}
        <span class="pbtn"><Icon name="play" filled size={30} /></span>
        <span class="plabel">Play here</span>
      </button>
    {/if}
  </div>
{/if}

<style>
  .player {
    position: relative;
    width: 100%;
    aspect-ratio: 16 / 9;
    border-radius: var(--radius);
    overflow: hidden;
    background: #0f0f0f;
  }

  iframe,
  .facade {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    border: 0;
  }

  .facade {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 0;
    background: #0f0f0f;
    color: #fff;
  }

  .facade img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0.75;
  }

  .pbtn {
    position: relative;
    width: 68px;
    height: 48px;
    border-radius: 14px;
    background: #c4302b;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 2px 10px rgb(0 0 0 / 0.4);
  }

  .plabel {
    position: relative;
    padding: 2px 10px;
    border-radius: 999px;
    background: rgb(0 0 0 / 0.55);
    font-size: 0.85rem;
    font-weight: 600;
  }

  .facade:hover .pbtn {
    filter: brightness(1.1);
  }
</style>
