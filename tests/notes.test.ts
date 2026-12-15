import { expect, test, vi } from 'vitest';
import { renderMarkdown, renderMarkdownInline, toggleTask } from '../src/lib/markdown';
import { emptyCollections, isDataPath, parseFile, toFiles } from '../src/lib/merge';
import { commitMessage } from '../src/lib/sync.svelte';
import { debounce } from '../src/lib/util';

test('notes are formatted from Markdown', () => {
  const html = renderMarkdown('# Data Cloud\n\n**Key** facts and *ideas*:\n- one\n- two\n\n1. first\n2. second\n\n> quoted\n\n`code` and ~~old~~\n\n| A | B |\n|---|---|\n| 1 | 2 |');
  expect(html).toContain('<h1>Data Cloud</h1>');
  expect(html).toContain('<strong>Key</strong>');
  expect(html).toContain('<em>ideas</em>');
  expect(html).toContain('<ul>\n<li>one</li>\n<li>two</li>\n</ul>');
  expect(html).toContain('<ol>\n<li>first</li>');
  expect(html).toContain('<blockquote>\n<p>quoted</p>');
  expect(html).toContain('<code>code</code>');
  expect(html).toContain('<s>old</s>');
  expect(html).toContain('<table>');
});

test('line breaks you type are kept', () => {
  expect(renderMarkdown('line one\nline two')).toBe('<p>line one<br>\nline two</p>\n');
});

test('HTML typed into a note shows as text, and links can’t run code', () => {
  const html = renderMarkdown('<img src=x onerror=alert(1)> <script>alert(1)</script>\n\n[a](javascript:alert(1)) [b](data:text/html;base64,PHNjcmlwdD4=) [c](vbscript:x)');
  expect(html).not.toContain('<img');
  expect(html).not.toContain('<script');
  expect(html).toContain('&lt;script&gt;');
  expect(html).not.toMatch(/href="(javascript|data|vbscript):/i);
  expect(renderMarkdownInline('<b onmouseover=alert(1)>x</b>')).toBe('&lt;b onmouseover=alert(1)&gt;x&lt;/b&gt;');
});

test('web links open in a new tab; only full addresses become links by themselves', () => {
  expect(renderMarkdown('[Trailhead](https://trailhead.salesforce.com)')).toBe('<p><a href="https://trailhead.salesforce.com" target="_blank" rel="noopener noreferrer">Trailhead</a></p>\n');
  expect(renderMarkdown('See https://help.salesforce.com/s/ for more')).toContain('<a href="https://help.salesforce.com/s/" target="_blank" rel="noopener noreferrer">https://help.salesforce.com/s/</a>');
  // Field names and file names aren't websites.
  expect(renderMarkdown('Account.Name, Contact.Email, www.example and README.md')).not.toContain('<a');
  // Links within the app stay in the app.
  expect(renderMarkdown('[the exam](#/exam/e1)')).toBe('<p><a href="#/exam/e1">the exam</a></p>\n');
  // Pictures load lazily and don't say where they were shown.
  expect(renderMarkdown('![chart](https://example.com/c.png)')).toContain('<img src="https://example.com/c.png" alt="chart" loading="lazy" referrerpolicy="no-referrer">');
});

test('to-dos: a box you can tick, which knows its line', () => {
  const text = 'Plan\n\n- [ ] Practice test 1\n- [x] Read the guide\n  - [ ] nested\n- not a to-do\n\n1. [ ] numbered\n- [ ]\n- [ ]x';
  const html = renderMarkdown(text);
  expect(html).toContain('<li class="task-item"><input type="checkbox" class="task" data-line="2" aria-label="To do">Practice test 1</li>');
  expect(html).toContain('<li class="task-item"><input type="checkbox" class="task" data-line="3" checked aria-label="Done">Read the guide');
  expect(html).toContain('data-line="4" aria-label="To do">nested</li>');
  expect(html).toContain('<li>not a to-do</li>');
  expect(html).toContain('data-line="7" aria-label="To do">numbered</li>');
  expect(html).toContain('data-line="8" aria-label="To do"></li>');
  expect(html).toContain('<li>[ ]x</li>');
  // Not in code, nor outside a list.
  expect(renderMarkdown('```\n- [ ] x\n```')).not.toContain('checkbox');
  expect(renderMarkdown('[ ] not in a list')).not.toContain('checkbox');
});

test('ticking a to-do changes just its line', () => {
  const text = 'Plan\r\n\r\n- [ ] Practice test 1\r\n- [x] Read the guide\r\n  * [ ] nested\r\n> - [ ] quoted\r\n3) [X] numbered';
  // The lines the boxes know are the lines toggleTask counts, Windows line breaks too.
  expect(renderMarkdown(text)).toContain('data-line="5"');
  expect(toggleTask(text, 2)).toBe(text.replace('- [ ] Practice', '- [x] Practice'));
  expect(toggleTask(text, 3)).toBe(text.replace('- [x] Read', '- [ ] Read'));
  expect(toggleTask(text, 4)).toBe(text.replace('* [ ] nested', '* [x] nested'));
  expect(toggleTask(text, 5)).toBe(text.replace('> - [ ] quoted', '> - [x] quoted'));
  expect(toggleTask(text, 6)).toBe(text.replace('3) [X]', '3) [ ]'));
  expect(toggleTask(text, 0)).toBeNull();
  expect(toggleTask(text, 99)).toBeNull();
  expect(toggleTask(text, -1)).toBeNull();
  expect(toggleTask(text, Number('x'))).toBeNull();
  expect(toggleTask('- [ ]x', 0)).toBeNull();
});

test('a study plan’s note: bold, italics, code and links, on one line', () => {
  expect(renderMarkdownInline('**Flagged** first, then *wrong* ones: [guide](https://example.com/g)')).toBe(
    '<strong>Flagged</strong> first, then <em>wrong</em> ones: <a href="https://example.com/g" target="_blank" rel="noopener noreferrer">guide</a>',
  );
  expect(renderMarkdownInline('# not a heading\n- nor a list')).toBe('# not a heading<br>\n- nor a list');
});

test('notes on an exam sync in exams/<exam>/exam-notes.json', () => {
  const c = emptyCollections();
  c.examNotes = [{ id: 'e1', examId: 'e1', createdAt: '2026-12-15T00:00:00.000Z', updatedAt: '2026-12-15T00:00:00.000Z', text: '# Key facts\n- [ ] Review segments', strokes: [] }];
  const files = toFiles(c);
  expect(isDataPath('exams/e1/exam-notes.json')).toBe(true);
  expect(parseFile(files.get('exams/e1/exam-notes.json')!).examNotes).toEqual(c.examNotes);
  expect(files.get('study.json')).not.toContain('Key facts');
  expect([...files.keys()].filter((p) => p.includes('Key facts') || files.get(p)!.includes('Key facts'))).toEqual(['exams/e1/exam-notes.json']);
  expect(commitMessage('exams/e1/exam-notes.json')).toBe('Update exam notes');
});

test('a note saved straight away (ticking a to-do) can’t be undone by a save still waiting', () => {
  vi.useFakeTimers();
  try {
    const saved: string[] = [];
    const soon = debounce((t: string) => saved.push(t), 600);
    soon('typed');
    soon.flush(); // the waiting save happens first…
    saved.push('ticked'); // …then the newer one
    vi.advanceTimersByTime(1000);
    expect(saved).toEqual(['typed', 'ticked']);
    soon.flush(); // nothing waiting: nothing saved
    soon('later');
    vi.advanceTimersByTime(599);
    expect(saved).toEqual(['typed', 'ticked']);
    vi.advanceTimersByTime(1);
    expect(saved).toEqual(['typed', 'ticked', 'later']);
  } finally {
    vi.useRealTimers();
  }
});
