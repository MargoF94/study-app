// Typed notes are Markdown, shown formatted: headings, bold and italics, lists, to-dos you can
// tick (- [ ] …), links, quotes, code and tables. Line breaks you type are kept.
// Safe to show as HTML: HTML typed into a note shows as text, and links that would run code
// (javascript: and the like) stay plain text.
import MarkdownIt, { type StateCore } from 'markdown-it';

const md = new MarkdownIt({ html: false, linkify: true, breaks: true });
// Only addresses with https:// (or http://) become links on their own: notes are full of words
// like Account.Name or README.md that would otherwise turn into links to made-up websites.
md.linkify.set({ fuzzyLink: false });

const renderToken: NonNullable<typeof md.renderer.rules.link_open> = (tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options);

// Web links open in a new tab and don't tell the site where they came from.
const linkOpen = md.renderer.rules.link_open ?? renderToken;
md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  if (/^https?:/i.test(String(tokens[idx].attrGet('href') ?? ''))) {
    tokens[idx].attrSet('target', '_blank');
    tokens[idx].attrSet('rel', 'noopener noreferrer');
  }
  return linkOpen(tokens, idx, options, env, self);
};

// Pictures load when they're about to show, without telling the site where they came from.
const image = md.renderer.rules.image ?? renderToken;
md.renderer.rules.image = (tokens, idx, options, env, self) => {
  tokens[idx].attrSet('loading', 'lazy');
  tokens[idx].attrSet('referrerpolicy', 'no-referrer');
  return image(tokens, idx, options, env, self);
};

/** "[ ] " or "[x] " at the start of a list item. */
const TASK = /^\[([ xX])\](?=\s|$)[ \t]*/;

/**
 * List items that start with [ ] or [x] become to-dos: a box you can tick. The box knows the
 * line of the note it's on (data-line), so ticking it can change that line (toggleTask).
 */
function tasks(state: StateCore) {
  const tokens = state.tokens;
  for (let i = 2; i < tokens.length; i++) {
    const inline = tokens[i];
    const para = tokens[i - 1];
    const item = tokens[i - 2];
    if (inline.type !== 'inline' || para.type !== 'paragraph_open' || item.type !== 'list_item_open') continue;
    const first = inline.children?.[0];
    const m = first && first.type === 'text' ? TASK.exec(first.content) : null;
    if (!first || !m || !para.map) continue;
    const done = m[1] !== ' ';
    first.content = first.content.slice(m[0].length);
    // Only these boxes are raw HTML: with html off, nothing typed in a note becomes HTML.
    const box = new state.Token('html_inline', '', 0);
    box.content = `<input type="checkbox" class="task" data-line="${para.map[0]}"${done ? ' checked' : ''} aria-label="${done ? 'Done' : 'To do'}">`;
    inline.children!.unshift(box);
    item.attrJoin('class', 'task-item');
  }
}
md.core.ruler.push('tasks', tasks);

/** A note as HTML, formatted from its Markdown. */
export function renderMarkdown(text: string): string {
  return md.render(text);
}

/** A short note as HTML on one line (a study plan's note): bold, italics, code and links. */
export function renderMarkdownInline(text: string): string {
  return md.renderInline(text);
}

/**
 * Ticks or unticks the to-do on line `line` of a note (counted from 0, as in data-line).
 * Returns the note's new text, or null if that line isn't a to-do.
 */
export function toggleTask(text: string, line: number): string | null {
  if (!Number.isInteger(line) || line < 0) return null;
  // Lines and the line breaks between them, so the breaks stay exactly as they were.
  const parts = text.split(/(\r\n?|\n)/);
  const at = line * 2;
  const l = parts[at];
  if (l === undefined) return null;
  const m = /^((?:[ \t]*>)*[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+)\[([ xX])\](?=\s|$)/.exec(l);
  if (!m) return null;
  parts[at] = m[1] + (m[2] === ' ' ? '[x]' : '[ ]') + l.slice(m[0].length);
  return parts.join('');
}
