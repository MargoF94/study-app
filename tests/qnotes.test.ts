import { expect, test } from 'vitest';
import { bySet, excerpts, hasNotes, liveRanges, matchesFilter, notesSearchText, type QuestionNotes } from '../src/lib/qnotes';
import type { Attachment, Ink, Question } from '../src/lib/types';

const q = (over: Partial<Question> = {}): Question => ({
  id: 'q1',
  examId: 'e1',
  setId: 's1',
  qid: '12',
  order: 0,
  topic: 'Segmentation',
  text: 'A marketer needs a segment that refreshes in real time for abandoned carts. Which feature should the consultant recommend?',
  options: ['Batch segment', 'Real-time segment', 'Data graph'],
  correct: [1],
  explanation: 'Real-time segments evaluate as events arrive, so they suit abandoned carts.',
  reference: '',
  createdAt: '',
  updatedAt: '',
  ...over,
});

const none: QuestionNotes = { text: '', written: false, ranges: [], files: [] };
const memo = { id: 'q1.memo', strokes: [{ tool: 'pen', color: 'ink', size: 2, pts: [1, 2, 0.5] }] } as Ink;
const file = { id: 'f1', name: 'screenshot.png', type: 'image/png' } as Attachment;

test('a question has notes when it has any kind of note', () => {
  expect(hasNotes(none)).toBe(false);
  expect(hasNotes({ ...none, text: '   \n' })).toBe(false);
  expect(hasNotes({ ...none, text: 'Remember: real time' })).toBe(true);
  expect(hasNotes({ ...none, memo })).toBe(true);
  expect(hasNotes({ ...none, written: true })).toBe(true);
  expect(hasNotes({ ...none, ranges: [{ f: 'q', s: 0, e: 3 }] })).toBe(true);
  expect(hasNotes({ ...none, files: [file] })).toBe(true);
});

test('the filter picks one kind of note', () => {
  const typed = { ...none, text: 'note' };
  const hand = { ...none, written: true };
  expect(matchesFilter(typed, 'typed')).toBe(true);
  expect(matchesFilter(typed, 'hand')).toBe(false);
  expect(matchesFilter(hand, 'hand')).toBe(true);
  expect(matchesFilter({ ...none, memo }, 'hand')).toBe(true);
  expect(matchesFilter({ ...none, ranges: [{ f: 'e', s: 0, e: 4 }] }, 'marks')).toBe(true);
  expect(matchesFilter({ ...none, files: [file] }, 'files')).toBe(true);
  expect(matchesFilter(none, 'all')).toBe(false);
  expect(matchesFilter(hand, 'all')).toBe(true);
});

test('highlights left past the end of their text (after an edit) are dropped', () => {
  const question = q({ options: ['Batch', 'Real-time'] });
  const kept = liveRanges(question, [
    { f: 'o1', s: 0, e: 4 },
    { f: 'o5', s: 0, e: 4 }, // that option is gone
    { f: 'o0', s: 9, e: 12 }, // past "Batch"
    { f: 'q', s: 5, e: 5 }, // empty
  ]);
  expect(kept).toEqual([{ f: 'o1', s: 0, e: 4 }]);
});

test('highlights come in reading order with a few words either side', () => {
  const question = q();
  const at = (field: 'q' | 'e', word: string) => {
    const text = field === 'q' ? question.text : question.explanation;
    const s = text.indexOf(word);
    return { f: field, s, e: s + word.length };
  };
  const list = excerpts(question, [at('e', 'events arrive'), { f: 'o1', s: 0, e: 9 }, at('q', 'real time')], 20);
  expect(list.map((x) => x.where)).toEqual(['Question', 'Option 2', 'Explanation']);

  const [inQuestion, inOption, inExplanation] = list;
  expect(inQuestion.text).toBe('real time');
  expect(inQuestion.before).toBe('…that refreshes in ');
  expect(inQuestion.after).toBe(' for abandoned…');
  // At the start of a short option: nothing before, the rest after.
  expect(inOption).toMatchObject({ before: '', text: 'Real-time', after: ' segment' });
  // A word cut in half at the start is left out.
  expect(inExplanation.before).toBe('…evaluate as ');
});

test('excerpts keep to one line and work without spaces (Japanese)', () => {
  const question = q({ text: 'First line\n\nsecond   line has the key term here', explanation: 'データクラウドのセグメントはリアルタイムで更新されます。' });
  const s = question.text.indexOf('key');
  const [one] = excerpts(question, [{ f: 'q', s, e: s + 8 }]);
  expect(one.before).toBe('First line second line has the ');
  expect(one.after).toBe(' here');

  const j = question.explanation.indexOf('リアルタイム');
  const [ja] = excerpts(question, [{ f: 'e', s: j, e: j + 6 }], 8);
  expect(ja.text).toBe('リアルタイム');
  expect(ja.before).toBe('…ドのセグメントは');
  expect(ja.after).toBe('で更新されます。');
});

test('search looks through the question, your note, its set and file names', () => {
  const text = notesSearchText(q(), { ...none, text: 'Remember the **Streaming** insight', files: [file] }, 'Udemy Practice Test 2');
  expect(text).toContain('q12');
  expect(text).toContain('udemy practice test 2');
  expect(text).toContain('streaming');
  expect(text).toContain('abandoned carts');
  expect(text).toContain('screenshot.png');
});

test('notes are grouped by set, keeping their order', () => {
  const items = [
    { q: q({ id: 'a1', setId: 'A' }) },
    { q: q({ id: 'b1', setId: 'B' }) },
    { q: q({ id: 'a2', setId: 'A' }) },
  ];
  expect(bySet(items).map((g) => [g.setId, g.items.map((x) => x.q.id)])).toEqual([
    ['A', ['a1', 'a2']],
    ['B', ['b1']],
  ]);
});
