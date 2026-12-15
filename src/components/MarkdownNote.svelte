<script lang="ts">
  // A typed note in Markdown. It shows formatted; tap it (or Edit) to change its text, and tap
  // anywhere else when you're done. An empty note is a text box straight away. Ticking a to-do
  // in the formatted note changes its text (onchange: save it); links open in a new tab.
  import { flushSync } from 'svelte';
  import { autosize } from '../lib/autosize';
  import { renderMarkdown, toggleTask } from '../lib/markdown';
  import Icon from './Icon.svelte';

  let {
    value = $bindable(''),
    label,
    placeholder = '',
    deps = null,
    rows = 3,
    focus = false,
    sticky = false,
    oninput,
    onfocus,
    onblur,
    onchange,
  }: {
    value?: string;
    /** What the note is, for screen readers: "Your note on this question". */
    label: string;
    placeholder?: string;
    /** Whatever changes the text from outside or its size, so the box fits again (see autosize). */
    deps?: unknown;
    rows?: number;
    /** Start typing straight away (after "Add a note"). */
    focus?: boolean;
    /** Tinted like a sticky note (notes on PDF pages). */
    sticky?: boolean;
    oninput?: (text: string) => void;
    onfocus?: () => void;
    /** Done typing: save now. */
    onblur?: (text: string) => void;
    /** A to-do was ticked or unticked in the formatted note: the new text, to save now. */
    onchange?: (text: string) => void;
  } = $props();

  let editing = $state(false);
  let box = $state<HTMLTextAreaElement>();
  const typing = $derived(editing || !value.trim());
  const html = $derived(typing ? '' : renderMarkdown(value));

  /** Shows the text, with the cursor at its end and the keyboard up. */
  function edit() {
    flushSync(() => (editing = true));
    if (!box) return;
    box.focus();
    box.setSelectionRange(box.value.length, box.value.length);
  }

  function tap(e: MouseEvent) {
    const el = e.target as HTMLElement;
    if (el instanceof HTMLInputElement && el.classList.contains('task')) {
      const next = toggleTask(value, Number(el.dataset.line));
      if (next === null) return void e.preventDefault();
      value = next;
      onchange?.(next);
      return;
    }
    // Links open; selecting words (to copy them) isn't a tap to edit.
    if (el.closest('a') || window.getSelection()?.toString()) return;
    edit();
  }

  function autofocus(el: HTMLTextAreaElement) {
    if (focus) el.focus();
  }
</script>

{#if typing}
  <textarea
    bind:this={box}
    class="mdtext"
    class:sticky
    {rows}
    bind:value
    use:autosize={deps}
    use:autofocus
    {placeholder}
    aria-label={label}
    onfocus={() => {
      editing = true;
      onfocus?.();
    }}
    oninput={() => oninput?.(value)}
    onblur={() => {
      editing = false;
      onblur?.(value);
    }}
    onkeydown={(e) => {
      if (e.key === 'Escape') box?.blur();
    }}
  ></textarea>
  {#if editing}
    <p class="mdhint">
      Markdown: <code>**bold**</code> <code>*italic*</code> <code># Heading</code> <code>- list</code> <code>- [ ] to-do</code> <code>[text](https://…)</code>
    </p>
  {/if}
{:else}
  <div class="mdview" class:sticky>
    <!-- Tapping the note edits it; keyboards use the Edit button. -->
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="md" onclick={tap}>{@html html}</div>
    <button type="button" class="btn ghost icon mdedit" onclick={edit} aria-label="Edit {label.charAt(0).toLowerCase() + label.slice(1)}" title="Edit"><Icon name="edit" size={17} /></button>
  </div>
{/if}

<style>
  .mdtext,
  .mdview {
    font-family: var(--read-body);
    font-size: calc(1rem * var(--read-scale));
    line-height: 1.5;
  }

  .mdtext {
    min-height: 0;
  }

  .mdview {
    position: relative;
    min-height: 42px;
    padding: 0.5em 2.7em 0.5em 0.7em;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    background: var(--surface);
    cursor: text;
  }

  .mdedit {
    position: absolute;
    top: 1px;
    right: 1px;
    color: var(--text-2);
  }

  .sticky {
    background: color-mix(in srgb, #f2c14e 14%, var(--surface));
    border-color: color-mix(in srgb, #f2c14e 55%, var(--border));
  }

  .mdhint {
    margin: -2px 0 0;
    color: var(--text-2);
    font-size: 0.78rem;
    line-height: 1.7;
  }

  .mdhint code {
    padding: 0.05em 0.3em;
    border-radius: 4px;
    background: var(--surface-2);
    font-family: 'Roboto Mono Variable', ui-monospace, Menlo, Consolas, monospace;
    font-size: 0.95em;
    white-space: nowrap;
  }
</style>
