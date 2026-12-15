export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** Today's date in local time as YYYY-MM-DD. */
export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** For searching and matching: full/half-width folding, case, katakana → hiragana, spaces collapsed. */
export function normalize(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
    .replace(/\s+/g, ' ')
    .trim();
}

export const collator = new Intl.Collator(['en', 'ja'], { sensitivity: 'base', numeric: true });

export function debounce<A extends unknown[]>(fn: (...args: A) => void, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let waiting: A | undefined;
  const run = (...args: A) => {
    clearTimeout(timer);
    waiting = args;
    timer = setTimeout(run.flush, ms);
  };
  /** Makes a waiting call now, so it can't land after something newer that is saved straight away. */
  run.flush = () => {
    clearTimeout(timer);
    const args = waiting;
    waiting = undefined;
    if (args) fn(...args);
  };
  return run;
}

/** An iPhone or iPad. (iPadOS Safari says it's a Mac, but Macs don't have touch screens.) */
export function isAppleMobile(
  ua = typeof navigator === 'undefined' ? '' : navigator.userAgent,
  touchPoints = typeof navigator === 'undefined' ? 0 : (navigator.maxTouchPoints ?? 0),
): boolean {
  return /\b(iPhone|iPad|iPod)\b/.test(ua) || (/\bMacintosh\b/.test(ua) && touchPoints > 1);
}

export function plural(n: number, one: string, many = one + 's'): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
}

/** Fisher–Yates shuffle (returns a new array). */
export function shuffle<T>(list: T[], random = Math.random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A link into the app (for calendar events), e.g. appLink('/exam/123'). */
export function appLink(path: string): string {
  return `${location.origin}${location.pathname}#${path}`;
}

/** Offers a text file for download. */
export function downloadText(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Device-only preferences (view mode, pencil setting): never synced. */
export function loadPref<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem('study-log:' + key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function savePref(key: string, value: unknown) {
  try {
    localStorage.setItem('study-log:' + key, JSON.stringify(value));
  } catch {
    /* private mode: the preference just isn't remembered */
  }
}
