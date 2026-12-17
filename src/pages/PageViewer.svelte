<script lang="ts">
  // An HTML page added to an exam (a study guide, a quiz…), shown in the app below the bar at
  // the top. It runs in a frame of its own that can't reach the app or your data (pages.ts).
  // What it saves, like your answers on its quiz, is kept with your data and syncs; it opens
  // where you left it on this device.
  import { onDestroy, untrack } from 'svelte';
  import Icon from '../components/Icon.svelte';
  import TopBar from '../components/TopBar.svelte';
  import { attachments } from '../lib/attachments.svelte';
  import { decodeHtml, MAX_STATE_CHARS, PAGE_SANDBOX, readMessage, withPrelude } from '../lib/pages';
  import { router } from '../lib/router.svelte';
  import { shareOrSave } from '../lib/share';
  import { store } from '../lib/store.svelte';
  import { toasts } from '../lib/toast.svelte';
  import type { PageState } from '../lib/types';
  import { debounce, loadPref, newId, savePref } from '../lib/util';

  let { id }: { id: string } = $props();

  const file = $derived(store.filesById.get(id));
  const back = $derived(file ? (file.questionId ? `#/exam/${file.examId}/study` : `#/exam/${file.examId}`) : '#/');
  const name = $derived(file ? file.title || file.name : 'Page');
  /** Marks the messages from this page (the frame is the real check). */
  const token = newId();
  const scrollKey = $derived(`page-scroll:${id}`);

  let srcdoc = $state('');
  let error = $state('');
  let frame = $state<HTMLIFrameElement>();
  let saved: File | null = null;
  /** What the page has saved so far, as it will be kept. */
  let kept: PageState = {};
  let tooBig = false;

  // The page as it was saved, with the app's script at its top (pages.ts). Built once: a newer
  // copy from another device shows the next time you open it.
  $effect(() => {
    const f = untrack(() => file);
    if (!f) return;
    let alive = true;
    void (async () => {
      try {
        await attachments.load(f); // downloads it if it isn't on this device yet
        const got = await attachments.file(f);
        if (!got) throw new Error(navigator.onLine ? 'This page isn’t on this device yet. It downloads after the next sync.' : 'This page isn’t on this device yet. Connect to the internet to download it.');
        const html = decodeHtml(new Uint8Array(await got.arrayBuffer()));
        if (!alive) return;
        saved = got;
        kept = { ...f.pageState };
        srcdoc = withPrelude(html, { state: kept, scroll: loadPref<number>(untrack(() => scrollKey), 0) }, token);
      } catch (e) {
        if (alive) error = e instanceof Error ? e.message : String(e);
      }
    })();
    return () => {
      alive = false;
    };
  });

  const keep = debounce(() => {
    if (JSON.stringify(kept).length > MAX_STATE_CHARS) {
      if (!tooBig) toasts.show('This page saves more than the app can keep, so what you do on it is only kept while it is open.', 'error', 7000);
      tooBig = true;
      return;
    }
    void store.savePageState(id, kept);
  }, 800);
  onDestroy(() => keep.flush());

  function onmessage(e: MessageEvent) {
    if (!frame || e.source !== frame.contentWindow) return;
    const m = readMessage(e.data, token);
    if (!m) return;
    if ('scroll' in m) return void savePref(scrollKey, m.scroll);
    kept = 'hot' in m ? { ...kept, hot: m.hot } : { ...kept, local: m.local };
    keep();
  }

  // The page fills the screen below the bar at the top, however tall that is.
  let bar = $state(57);
  $effect(() => {
    const el = document.querySelector<HTMLElement>('header.topbar');
    if (!el) return;
    const measure = () => (bar = el.offsetHeight);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  });

  async function remove() {
    if (!file || !confirm(`Delete “${name}”?`)) return;
    const examId = file.examId;
    await store.deleteAttachments([file]);
    toasts.show('Page deleted.');
    router.go(`/exam/${examId}`);
  }
</script>

<svelte:window {onmessage} />

<TopBar {back} backLabel={file?.questionId ? 'Question' : 'Exam'} title={name} sub={file?.title ? file.name : ''}>
  {#snippet actions()}
    <button type="button" class="btn ghost icon" aria-label="Save or share the page" title="Save or share the page" disabled={!srcdoc} onclick={() => saved && shareOrSave(saved)}><Icon name="share" /></button>
    {#if file && !file.questionId}
      <button type="button" class="btn ghost icon" aria-label="Delete the page" title="Delete" onclick={remove}><Icon name="trash" /></button>
    {/if}
  {/snippet}
</TopBar>

{#if !file}
  <div class="page-body"><div class="card empty">This page was deleted. <a href="#/">Back to your exams</a></div></div>
{:else if srcdoc}
  <iframe bind:this={frame} class="pageframe" style:--bar="{bar}px" title={name} {srcdoc} sandbox={PAGE_SANDBOX} referrerpolicy="no-referrer" allow="fullscreen; clipboard-write"></iframe>
{:else}
  <div class="page-body"><p class="muted m0">{error || 'Loading…'}</p></div>
{/if}

<style>
  .pageframe {
    display: block;
    width: 100%;
    height: calc(100vh - var(--bar));
    height: calc(100dvh - var(--bar));
    border: 0;
    background: var(--bg);
  }
</style>
