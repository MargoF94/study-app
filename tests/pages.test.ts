import { runInNewContext } from 'node:vm';
import { expect, test } from 'vitest';
import { isHtml, kindOf } from '../src/lib/files';
import { decodeHtml, PAGE_SANDBOX, pageTitle, readMessage, withPrelude } from '../src/lib/pages';

test('HTML files are recognised by type or name', () => {
  expect(isHtml({ type: 'text/html', name: 'x' })).toBe(true);
  expect(isHtml({ type: 'text/html; charset=utf-8', name: 'x' })).toBe(true);
  expect(isHtml({ type: '', name: 'Guide.HTML' })).toBe(true);
  expect(isHtml({ type: 'application/octet-stream', name: 'guide.htm' })).toBe(true);
  expect(isHtml({ type: 'application/pdf', name: 'guide.pdf' })).toBe(false);
  expect(isHtml({ type: 'text/plain', name: 'notes.txt' })).toBe(false);
  expect(kindOf('guide.html', 'text/html')).toBe('doc');
});

test('a page’s frame can run scripts but never gets the app’s origin', () => {
  const tokens = PAGE_SANDBOX.split(' ');
  expect(tokens).toContain('allow-scripts');
  expect(tokens).not.toContain('allow-same-origin');
  expect(tokens).not.toContain('allow-top-navigation');
});

test('pages are read in the character set they say they are in', () => {
  const utf8 = new TextEncoder().encode('<title>試験対策</title>');
  expect(decodeHtml(utf8)).toBe('<title>試験対策</title>');
  expect(decodeHtml(new Uint8Array([0xef, 0xbb, 0xbf, ...utf8]))).toBe('<title>試験対策</title>');
  // 日本語 in Shift_JIS, said by both kinds of <meta>
  const sjis = [0x93, 0xfa, 0x96, 0x7b, 0x8c, 0xea];
  const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
  for (const meta of ['<meta charset="Shift_JIS">', '<meta http-equiv="Content-Type" content="text/html; charset=shift_jis">']) {
    const bytes = new Uint8Array([...ascii(`<html><head>${meta}<title>`), ...sjis, ...ascii('</title>')]);
    expect(pageTitle(decodeHtml(bytes))).toBe('日本語');
  }
  // An unknown character set: UTF-8
  expect(decodeHtml(new Uint8Array([...ascii('<meta charset="nonsense">'), ...utf8]))).toContain('試験対策');
});

test('a page’s title comes from its <title>', () => {
  expect(pageTitle('<html><head><title>\n  Marketing Cloud Next &amp; Data 360 &#x2014; notes &#39;27\n</title>')).toBe("Marketing Cloud Next & Data 360 — notes '27");
  expect(pageTitle('<title lang="ja">Marketing Cloud Next コンサルタント対策</title>')).toBe('Marketing Cloud Next コンサルタント対策');
  expect(pageTitle('<html><body>No title</body></html>')).toBe('');
});

const PAGE = '<!DOCTYPE html>\n<html lang="ja">\n<head>\n<meta charset="utf-8">\n<title>T</title>\n</head><body><header>x</header></body></html>';

test('the app’s script goes first in the page, after <!DOCTYPE>', () => {
  const out = withPrelude(PAGE, {}, 'tok');
  expect(out.startsWith('<!DOCTYPE html>\n<html lang="ja">\n<head><script>(function () {')).toBe(true);
  expect(out.endsWith('</script>\n<meta charset="utf-8">\n<title>T</title>\n</head><body><header>x</header></body></html>')).toBe(true);
  expect(withPrelude('<!doctype html><html><body>x', {}, 't')).toMatch(/^<!doctype html><html><script>/);
  expect(withPrelude('<!doctype html><p>x', {}, 't')).toMatch(/^<!doctype html><script>/);
  expect(withPrelude('<p>x</p>', {}, 't')).toMatch(/^<script>/);
  expect(withPrelude('<html><header>x</header>', {}, 't')).toMatch(/^<html><script>/); // <header> isn't <head>
});

/** Runs the app's script from a page in a pretend browser window; returns the window and what it told the app. */
function run(html: string) {
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1];
  const sent: Record<string, unknown>[] = [];
  const listeners: Record<string, ((e: unknown) => void)[]> = {};
  const win: Record<string, unknown> = {
    parent: { postMessage: (m: Record<string, unknown>) => sent.push(m) },
    addEventListener: (type: string, fn: (e: unknown) => void) => (listeners[type] ??= []).push(fn),
    setTimeout,
    scrollY: 0,
    scrollTo: () => {},
    document: {},
  };
  win.window = win;
  runInNewContext(script, win);
  return { win: win as Record<string, any>, sent, listeners };
}

test('what a page keeps in localStorage is handed to the app, and given back next time', () => {
  const { win, sent } = run(withPrelude(PAGE, { state: { local: { seen: '3' } } }, 'tok'));
  const ls = win.localStorage;
  expect(ls.getItem('seen')).toBe('3');
  expect(ls.seen).toBe('3');
  expect(ls.length).toBe(1);
  ls.setItem('answers', JSON.stringify({ q1: 'B' }));
  ls.done = 1; // set like a property: kept as a string
  expect(ls.getItem('done')).toBe('1');
  expect(Object.keys(ls)).toEqual(['seen', 'answers', 'done']);
  expect('answers' in ls && 'length' in ls).toBe(true);
  delete ls.seen;
  ls.removeItem('nothing');
  expect(ls.key(0)).toBe('answers');
  expect(ls.getItem('seen')).toBeNull();
  expect(sent.length).toBe(3); // set, set, delete (removing nothing says nothing)
  const last = readMessage(sent[2], 'tok');
  expect(last).toEqual({ local: { answers: '{"q1":"B"}', done: '1' } });
  expect(readMessage(sent[2], 'other page')).toBeNull();
  ls.clear();
  expect(ls.length).toBe(0);
  expect(readMessage(sent[3], 'tok')).toEqual({ local: {} });
  // sessionStorage works for the visit, and isn't kept
  win.sessionStorage.setItem('x', 'y');
  expect(win.sessionStorage.getItem('x')).toBe('y');
  expect(sent.length).toBe(4);
});

test('pages made with Claude get their saved state back (window.claude.hot)', async () => {
  const { win, sent } = run(withPrelude(PAGE, { state: { hot: { answers: { 0: 1 }, graded: true } } }, 'tok'));
  const got = await new Promise((resolve) => win.claude.hot.ready(resolve));
  expect(got).toEqual({ answers: { 0: 1 }, graded: true });
  win.claude.hot.snapshot(() => ({ answers: { 0: 1, 5: 2 }, graded: false, when: undefined }));
  expect(readMessage(sent[0], 'tok')).toEqual({ hot: { answers: { 0: 1, 5: 2 }, graded: false } });
  // Nothing saved yet: ready gets nothing
  const fresh = run(withPrelude(PAGE, {}, 'tok'));
  expect(await new Promise((resolve) => fresh.win.claude.hot.ready(resolve))).toBeUndefined();
});

test('what a page saved can’t break out of the app’s script', () => {
  const evil = '</script><script>window.pwned = 1</script><!--';
  const html = withPrelude(PAGE, { state: { local: { note: evil }, hot: evil } }, 'tok');
  expect(html.match(/<\/script>/g)?.length).toBe(1);
  expect(html).not.toContain('<!--');
  const { win } = run(html);
  expect(win.localStorage.getItem('note')).toBe(evil);
  expect(win.pwned).toBeUndefined();
});

test('how far down you are is sent to the app, now and then', async () => {
  const { win, sent, listeners } = run(withPrelude(PAGE, {}, 'tok'));
  win.scrollY = 1234.4;
  listeners.scroll[0]({});
  listeners.scroll[0]({});
  await new Promise((r) => setTimeout(r, 450));
  expect(sent.map((m) => readMessage(m, 'tok'))).toEqual([{ scroll: 1234 }]);
});

test('only well-formed messages from the page are used', () => {
  expect(readMessage(null, 't')).toBeNull();
  expect(readMessage('hello', 't')).toBeNull();
  expect(readMessage({ studyPage: 't', scroll: -5 }, 't')).toBeNull();
  expect(readMessage({ studyPage: 't', scroll: 'far' }, 't')).toBeNull();
  expect(readMessage({ studyPage: 't', local: { a: 1 } }, 't')).toBeNull();
  expect(readMessage({ studyPage: 't', local: ['a'] }, 't')).toBeNull();
  expect(readMessage({ studyPage: 't', other: 1 }, 't')).toBeNull();
  expect(readMessage({ studyPage: 't', hot: null }, 't')).toEqual({ hot: null });
});
