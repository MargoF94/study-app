// HTML pages added to an exam (a study guide, a quiz…), shown inside the app.
//
// A page runs in a frame of its own, sandboxed without allow-same-origin: its scripts work, but
// it gets a made-up origin, so it can't see the app, your data or your GitHub token, and it
// can't take the app to another address. A short script put at the top of the page:
// - stands in for localStorage and sessionStorage, which such a page can't use (a page that
//   reads them would stop working), and keeps what the page puts in localStorage with your data;
// - stands in for window.claude.hot, which pages made with Claude use to keep their state, like
//   the answers on their quiz;
// - makes links work: #links scroll the page (in the frame they would load the app instead),
//   other links open in a new tab;
// - tells the app how far down you are, so the page opens there next time (on this device).
import type { PageState } from './types';

/** What a page may do in its frame. Never allow-same-origin: with scripts, that would give it the app's data. */
export const PAGE_SANDBOX = 'allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads';

/** The most a page may keep (characters of JSON). More is kept only while the page is open. */
export const MAX_STATE_CHARS = 250_000;

/** The page's text, in the character set it says it's in (UTF-8 unless it says otherwise). */
export function decodeHtml(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return new TextDecoder('utf-8').decode(bytes);
  // <meta charset="…"> or <meta http-equiv="Content-Type" content="text/html; charset=…">, near the top.
  const head = new TextDecoder('windows-1252').decode(bytes.subarray(0, 4096));
  let label = /<meta[^>]+charset\s*=\s*["']?\s*([\w.:-]+)/i.exec(head)?.[1] ?? 'utf-8';
  if (/^utf-16/i.test(label)) label = 'utf-8'; // what browsers do too: a page that says UTF-16 here isn't
  try {
    return new TextDecoder(label).decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** The page's own title (its <title>), or "" when it has none. */
export function pageTitle(html: string): string {
  const raw = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '';
  const text = raw.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]+);/gi, (m, e: string) => {
    if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? m;
    const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
  });
  return text.replace(/\s+/g, ' ').trim().slice(0, 150);
}

// Runs in the page, before its own scripts. Plain old JavaScript: pages are shown as they are.
const PRELUDE = `(function () {
  var d = __DATA__;
  function post(msg) {
    msg.studyPage = d.token;
    try { parent.postMessage(msg, '*'); } catch (e) {}
  }
  function storage(start, changed) {
    var map = new Map();
    if (start) Object.keys(start).forEach(function (k) { map.set(k, String(start[k])); });
    function tell() { if (changed) changed(Object.fromEntries(map)); }
    var api = {
      key: function (i) { var keys = Array.from(map.keys()); return i >= 0 && i < keys.length ? keys[i] : null; },
      getItem: function (k) { k = String(k); return map.has(k) ? map.get(k) : null; },
      setItem: function (k, v) { map.set(String(k), String(v)); tell(); },
      removeItem: function (k) { if (map.delete(String(k))) tell(); },
      clear: function () { if (map.size) { map.clear(); tell(); } }
    };
    var own = function (p) { return typeof p === 'string' && !(p in api) && map.has(p); };
    return new Proxy(api, {
      get: function (t, p) { return p === 'length' ? map.size : own(p) ? map.get(p) : t[p]; },
      set: function (t, p, v) { if (typeof p !== 'string' || p in api) return false; api.setItem(p, v); return true; },
      deleteProperty: function (t, p) { if (typeof p === 'string') api.removeItem(p); return true; },
      has: function (t, p) { return p === 'length' || p in t || (typeof p === 'string' && map.has(p)); },
      ownKeys: function () { return Array.from(map.keys()); },
      getOwnPropertyDescriptor: function (t, p) { return own(p) ? { value: map.get(p), writable: true, enumerable: true, configurable: true } : undefined; }
    });
  }
  var local = storage(d.local, function (all) { post({ local: all }); });
  var session = storage(null, null);
  try { Object.defineProperty(window, 'localStorage', { value: local, configurable: true }); } catch (e) {}
  try { Object.defineProperty(window, 'sessionStorage', { value: session, configurable: true }); } catch (e) {}

  var hot = d.hot === null ? undefined : d.hot;
  var claude = window.claude || {};
  claude.hot = {
    ready: function (cb) { Promise.resolve().then(function () { cb(hot); }); },
    snapshot: function (get) {
      try {
        hot = JSON.parse(JSON.stringify(typeof get === 'function' ? get() : get) || 'null');
        post({ hot: hot });
      } catch (e) {}
    }
  };
  window.claude = claude;

  // On window: after the page's own handlers, which may have taken care of the click.
  window.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || !e.target || !e.target.closest) return;
    var a = e.target.closest('a[href]');
    if (!a || a.hasAttribute('download')) return;
    var href = a.getAttribute('href').trim();
    if (href.charAt(0) === '#') {
      e.preventDefault();
      var id = href.slice(1);
      try { id = decodeURIComponent(id); } catch (err) {}
      var el = id && (document.getElementById(id) || document.getElementsByName(id)[0]);
      if (el) el.scrollIntoView();
      else if (!id || id.toLowerCase() === 'top') window.scrollTo(0, 0);
      return;
    }
    if (/^javascript:/i.test(href)) return;
    var target = (a.getAttribute('target') || '').toLowerCase();
    if (target && target !== '_self' && target !== '_parent' && target !== '_top') return;
    e.preventDefault();
    window.open(a.href, '_blank', 'noopener');
  });

  var lastY = -1, timer = 0;
  addEventListener('scroll', function () {
    if (timer) return;
    timer = setTimeout(function () {
      timer = 0;
      var y = Math.round(window.scrollY);
      if (y !== lastY) { lastY = y; post({ scroll: y }); }
    }, 400);
  }, { passive: true });
  if (d.scroll > 0) addEventListener('load', function () {
    try { window.scrollTo({ top: d.scroll, behavior: 'instant' }); } catch (e) { window.scrollTo(0, d.scroll); }
  });
})();`;

/**
 * The page with the app's script at its top: before the page's own scripts, after <!DOCTYPE>
 * (which must stay first). `token` marks the messages from this page.
 */
export function withPrelude(html: string, start: { state?: PageState; scroll?: number }, token: string): string {
  const data = JSON.stringify({ token, hot: start.state?.hot ?? null, local: start.state?.local ?? {}, scroll: start.scroll ?? 0 })
    // Nothing in it can end the script early.
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  const tag = `<script>${PRELUDE.replace('__DATA__', () => data)}</script>`;
  const after = (re: RegExp) => {
    const m = re.exec(html);
    return m ? m.index + m[0].length : -1;
  };
  let at = after(/<head(?:\s[^>]*)?>/i);
  if (at < 0) at = after(/<html(?:\s[^>]*)?>/i);
  if (at < 0) at = after(/^\s*<!doctype[^>]*>/i);
  if (at < 0) at = 0;
  return html.slice(0, at) + tag + html.slice(at);
}

export type PageMessage = { hot: unknown } | { local: Record<string, string> } | { scroll: number };

/** A message from the page with this token, checked; null for anything else. */
export function readMessage(data: unknown, token: string): PageMessage | null {
  if (!data || typeof data !== 'object' || (data as { studyPage?: unknown }).studyPage !== token) return null;
  const m = data as Record<string, unknown>;
  if ('scroll' in m) return typeof m.scroll === 'number' && Number.isFinite(m.scroll) && m.scroll >= 0 ? { scroll: Math.round(m.scroll) } : null;
  if ('local' in m) {
    const local = m.local;
    if (!local || typeof local !== 'object' || Array.isArray(local)) return null;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(local)) {
      if (typeof v !== 'string') return null;
      out[k] = v;
    }
    return { local: out };
  }
  if ('hot' in m) {
    try {
      return { hot: JSON.parse(JSON.stringify(m.hot) ?? 'null') as unknown };
    } catch {
      return null;
    }
  }
  return null;
}
