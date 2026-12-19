// Your notes on single questions, gathered for the exam's Notes page: typed notes, handwritten
// memos, writing on the question, highlights and attached files.
import type { Attachment, Ink, MarkField, MarkRange, Question } from './types';
import { normalize } from './util';

export interface QuestionNotes {
  /** The typed note (Markdown). */
  text: string;
  /** The handwritten memo, when there is writing on it. */
  memo?: Ink;
  /** Whether there is writing on the question itself. */
  written: boolean;
  /** Highlights (only those that still fit their text: an edit can leave some past its end). */
  ranges: MarkRange[];
  files: Attachment[];
}

/** What the Notes page shows: everything, or questions with one kind of note. */
export type NotesFilter = 'all' | 'typed' | 'hand' | 'marks' | 'files';

export const NOTES_FILTERS: [NotesFilter, string][] = [
  ['all', 'Everything'],
  ['typed', 'Typed'],
  ['hand', 'Handwriting'],
  ['marks', 'Highlights'],
  ['files', 'Files'],
];

export function hasNotes(n: QuestionNotes): boolean {
  return !!n.text.trim() || !!n.memo || n.written || n.ranges.length > 0 || n.files.length > 0;
}

export function matchesFilter(n: QuestionNotes, f: NotesFilter): boolean {
  switch (f) {
    case 'typed':
      return !!n.text.trim();
    case 'hand':
      return !!n.memo || n.written;
    case 'marks':
      return n.ranges.length > 0;
    case 'files':
      return n.files.length > 0;
    default:
      return hasNotes(n);
  }
}

/** The text a highlight sits in. */
export function fieldText(q: Question, f: MarkField): string {
  if (f === 'q') return q.text;
  if (f === 'e') return q.explanation;
  return q.options[Number(f.slice(1))] ?? '';
}

/** Highlights that still fit their text. */
export function liveRanges(q: Question, ranges: MarkRange[]): MarkRange[] {
  return ranges.filter((r) => r.e > r.s && r.s < fieldText(q, r.f).length);
}

export function whereLabel(f: MarkField): string {
  return f === 'q' ? 'Question' : f === 'e' ? 'Explanation' : `Option ${Number(f.slice(1)) + 1}`;
}

export interface Excerpt {
  field: MarkField;
  /** Where it is: "Question", "Option 2", "Explanation". */
  where: string;
  /** A few words before the highlight ("…" when cut). */
  before: string;
  text: string;
  /** A few words after it. */
  after: string;
}

const rank = (f: MarkField) => (f === 'q' ? -1 : f === 'e' ? Number.MAX_SAFE_INTEGER : Number(f.slice(1)));
const oneLine = (s: string) => s.replace(/\s+/g, ' ');

/** About the last `n` characters of the text before a highlight, starting at a word. */
function lead(text: string, n: number): string {
  if (text.length <= n) return oneLine(text).replace(/^ /, '');
  let cut = text.slice(text.length - n);
  // Cut in the middle of a word: start at the next one (text without spaces, like Japanese, stays as it is).
  if (!/\s/.test(text[text.length - n - 1])) {
    const space = cut.search(/\s/);
    if (space >= 0 && space < cut.length - 1) cut = cut.slice(space + 1);
  }
  return '…' + oneLine(cut).replace(/^ /, '');
}

/** About the first `n` characters of the text after a highlight, ending at a word. */
function tail(text: string, n: number): string {
  if (text.length <= n) return oneLine(text).replace(/ $/, '');
  let cut = text.slice(0, n);
  // Cut in the middle of a word: end at the one before.
  if (!/\s/.test(text[n])) {
    const space = cut.search(/\s\S*$/);
    if (space > 0) cut = cut.slice(0, space);
  }
  return oneLine(cut).replace(/ $/, '') + '…';
}

/** Your highlights with a few words either side, in reading order: question, options, explanation. */
export function excerpts(q: Question, ranges: MarkRange[], around = 40): Excerpt[] {
  const out: Excerpt[] = [];
  const sorted = [...ranges].sort((a, b) => rank(a.f) - rank(b.f) || a.s - b.s);
  for (const r of sorted) {
    const full = fieldText(q, r.f);
    const s = Math.max(0, r.s);
    const e = Math.min(r.e, full.length);
    if (e <= s) continue;
    out.push({ field: r.f, where: whereLabel(r.f), before: lead(full.slice(0, s), around), text: oneLine(full.slice(s, e)), after: tail(full.slice(e), around) });
  }
  return out;
}

/** Everything a search on the Notes page looks through, ready to compare with a normalized search. */
export function notesSearchText(q: Question, n: QuestionNotes, setName: string): string {
  return normalize([setName, q.qid ? `Q${q.qid}` : '', q.topic, q.text, ...q.options, q.explanation, n.text, ...n.files.map((f) => f.name)].join(' '));
}

/** Items grouped by their question's set, sets in the order they first appear, items in order within each. */
export function bySet<T extends { q: Question }>(items: T[]): { setId: string; items: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const it of items) {
    const g = groups.get(it.q.setId);
    if (g) g.push(it);
    else groups.set(it.q.setId, [it]);
  }
  return [...groups].map(([setId, list]) => ({ setId, items: list }));
}
