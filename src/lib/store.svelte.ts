// In-memory data backed by IndexedDB. Components read `store.*`;
// all writes go through the methods here so they persist and trigger sync.
import * as db from './db';
import { questionOrder, type ImportRecords } from './import/plan';
import { emptyCollections, mergeCollections } from './merge';
import { hasNotes, liveRanges, type QuestionNotes } from './qnotes';
import { COLLECTION_NAMES } from './types';
import type { Attachment, BaseRecord, CollectionName, Collections, Course, CourseNote, CourseTheme, Exam, ExamNote, Ink, Link, LinkGroup, Marks, Note, PageState, PdfNote, Progress, Question, QuestionSet, Session, Settings, StudyPlan, Video, VideoStatus } from './types';
import { collator, nowIso } from './util';

type Listener = () => void;

const live = <T extends BaseRecord>(list: T[]) => list.filter((r) => !r.deleted);
const byId = <T extends BaseRecord>(list: T[]) => new Map(live(list).map((r) => [r.id, r]));

function groupBy<T>(list: T[], key: (x: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const x of list) {
    const k = key(x);
    const g = out.get(k);
    if (g) g.push(x);
    else out.set(k, [x]);
  }
  return out;
}

/** By their place, then the order they were added. */
const byOrder = <T extends BaseRecord & { order: number }>(a: T, b: T) => a.order - b.order || a.createdAt.localeCompare(b.createdAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

const DEFAULT_SETTINGS: Settings = { id: 'settings', createdAt: '1970-01-01T00:00:00.000Z', updatedAt: '1970-01-01T00:00:00.000Z', theme: 'system' };

class Store {
  data = $state.raw<Collections>(emptyCollections());
  loaded = $state(false);

  exams = $derived(live(this.data.exams).sort((a, b) => a.order - b.order || collator.compare(a.name, b.name)));
  examsById = $derived(byId(this.data.exams));
  sets = $derived(live(this.data.sets).sort((a, b) => a.order - b.order || collator.compare(a.name, b.name)));
  setsById = $derived(byId(this.data.sets));
  setsByExam = $derived(groupBy(this.sets, (s) => s.examId));
  questionsById = $derived(byId(this.data.questions));
  /** Each exam's questions, in file order (set by set). */
  questionsByExam = $derived.by(() => {
    const sort = questionOrder(this.sets);
    const groups = groupBy(live(this.data.questions), (q) => q.examId);
    for (const list of groups.values()) list.sort(sort);
    return groups;
  });
  notes = $derived(byId(this.data.notes));
  marks = $derived(byId(this.data.marks));
  ink = $derived(byId(this.data.ink));
  progress = $derived(byId(this.data.progress));
  sessions = $derived(byId(this.data.sessions));
  /** Each exam's links, in the order they were added. */
  linksByExam = $derived(groupBy(live(this.data.links).sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt)), (l) => l.examId));
  linksById = $derived(byId(this.data.links));
  /** Study time you planned, for every exam. */
  plans = $derived(live(this.data.plans).sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start)));
  plansById = $derived(byId(this.data.plans));
  /** Each exam's groups of links, in their order. */
  linkGroupsByExam = $derived(groupBy(live(this.data.linkGroups).sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt)), (g) => g.examId));
  /** Each question's attached files, in the order they were added. */
  filesByQuestion = $derived(groupBy(live(this.data.files).filter((f) => f.questionId).sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt)), (f) => f.questionId!));
  /** Each exam's own documents (its PDFs), in the order they were added. */
  docsByExam = $derived(groupBy(live(this.data.files).filter((f) => !f.questionId).sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt)), (f) => f.examId));
  filesById = $derived(byId(this.data.files));
  /** Notes on PDFs, by file, then page. */
  pdfNotesByFile = $derived.by(() => {
    const out = new Map<string, Map<number, PdfNote>>();
    for (const n of live(this.data.pdfNotes)) {
      let pages = out.get(n.fileId);
      if (!pages) out.set(n.fileId, (pages = new Map()));
      pages.set(n.page, n);
    }
    return out;
  });
  /** Each exam's video courses, in their order. */
  coursesByExam = $derived(groupBy(live(this.data.courses).sort(byOrder), (c) => c.examId));
  coursesById = $derived(byId(this.data.courses));
  /** Each course's themes, in their order. */
  themesByCourse = $derived(groupBy(live(this.data.courseThemes).sort(byOrder), (t) => t.courseId));
  themesById = $derived(byId(this.data.courseThemes));
  /** Each course's videos, each theme's in their order (see courseOutline for the whole course). */
  videosByCourse = $derived(groupBy(live(this.data.videos).sort(byOrder), (v) => v.courseId));
  videosById = $derived(byId(this.data.videos));
  /** Your notes on courses and videos, by the course's or video's id. */
  courseNotes = $derived(byId(this.data.courseNotes));
  /** Your notes on each exam, by the exam's id. */
  examNotes = $derived(byId(this.data.examNotes));
  settings = $derived<Settings>(this.data.settings.find((s) => s.id === 'settings' && !s.deleted) ?? DEFAULT_SETTINGS);

  #listeners = new Set<Listener>();

  // Other open tabs share their changes here, so every tab's copy stays current.
  #channel: BroadcastChannel | null = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('study-log-data') : null;

  constructor() {
    this.#channel?.addEventListener('message', (e: MessageEvent) => {
      const { name, records, local } = e.data as { name: CollectionName; records: BaseRecord[]; local: boolean };
      if (!this.loaded || !COLLECTION_NAMES.includes(name)) return;
      this.data = mergeCollections(this.data, { [name]: records });
      if (local) this.#emit();
    });
  }

  #broadcast(name: CollectionName, records: BaseRecord[], local: boolean) {
    try {
      this.#channel?.postMessage({ name, records, local });
    } catch {
      /* another tab catches up when it next loads */
    }
  }

  async load(): Promise<void> {
    this.data = await db.loadAll();
    this.loaded = true;
  }

  /** Called after every local change (used to schedule sync). */
  onChange(fn: Listener): () => void {
    this.#listeners.add(fn);
    return () => this.#listeners.delete(fn);
  }

  #emit() {
    for (const fn of this.#listeners) fn();
  }

  /** Inserts or updates records, stamping updatedAt. */
  async put<K extends CollectionName>(name: K, records: Collections[K][number][]): Promise<void> {
    if (records.length === 0) return;
    const now = nowIso();
    // Snapshot: records may contain reactive proxies, which IndexedDB cannot store.
    const stamped = records.map((r) => ({ ...$state.snapshot(r), createdAt: r.createdAt || now, updatedAt: now }));
    const ids = new Set(stamped.map((r) => r.id));
    const next = [...(this.data[name] as BaseRecord[]).filter((r) => !ids.has(r.id)), ...stamped];
    this.data = { ...this.data, [name]: next };
    await db.saveRecords(name, stamped);
    this.#broadcast(name, stamped, true);
    this.#emit();
  }

  /** Soft-deletes records so the deletion syncs to other devices. */
  async remove<K extends CollectionName>(name: K, records: BaseRecord[]): Promise<void> {
    await this.put(name, records.map((r) => ({ ...r, deleted: true })) as Collections[K][number][]);
  }

  /**
   * Merges records from another copy (sync or backup). Only records newer than the local
   * ones are written. Does not trigger sync. Returns the number of changed records.
   */
  async applyRemote(remote: Partial<Collections>): Promise<number> {
    let count = 0;
    const changed: [CollectionName, BaseRecord[]][] = [];
    for (const name of COLLECTION_NAMES) {
      const incoming = (remote[name] ?? []) as BaseRecord[];
      if (!incoming.length) continue;
      const local = new Map((this.data[name] as BaseRecord[]).map((r) => [r.id, r]));
      const newer = incoming.filter((r) => {
        const mine = local.get(r.id);
        return !mine || r.updatedAt > mine.updatedAt;
      });
      if (newer.length) {
        changed.push([name, newer]);
        count += newer.length;
      }
    }
    if (count === 0) return 0;
    this.data = mergeCollections(this.data, remote);
    for (const [name, records] of changed) {
      await db.saveRecords(name, records);
      this.#broadcast(name, records, false);
    }
    return count;
  }

  // ---- queries -------------------------------------------------------

  exam(id: string): Exam | undefined {
    return this.examsById.get(id);
  }

  question(id: string): Question | undefined {
    return this.questionsById.get(id);
  }

  questionsOf(examId: string): Question[] {
    return this.questionsByExam.get(examId) ?? [];
  }

  setsOf(examId: string): QuestionSet[] {
    return this.setsByExam.get(examId) ?? [];
  }

  /** Topics in the order they first appear. */
  topicsOf(examId: string): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const q of this.questionsOf(examId)) {
      if (!seen.has(q.topic)) {
        seen.add(q.topic);
        out.push(q.topic);
      }
    }
    return out;
  }

  linksOf(examId: string): Link[] {
    return this.linksByExam.get(examId) ?? [];
  }

  linkGroupsOf(examId: string): LinkGroup[] {
    return this.linkGroupsByExam.get(examId) ?? [];
  }

  attachmentsFor(q: Question): Attachment[] {
    return this.filesByQuestion.get(q.id) ?? [];
  }

  docsOf(examId: string): Attachment[] {
    return this.docsByExam.get(examId) ?? [];
  }

  /** A question's own links (not the exam's). */
  linksFor(q: Question): Link[] {
    return this.linksOf(q.examId).filter((l) => l.questionId === q.id);
  }

  inkFor(questionId: string, area: Ink['area']): Ink | undefined {
    return this.ink.get(`${questionId}.${area}`);
  }

  /** Your notes on one question: typed, handwritten, highlights and files. */
  notesOn(q: Question): QuestionNotes {
    const memo = this.inkFor(q.id, 'memo');
    return {
      text: this.notes.get(q.id)?.text ?? '',
      memo: memo?.strokes.length ? memo : undefined,
      written: !!this.inkFor(q.id, 'page')?.strokes.length,
      ranges: liveRanges(q, this.marks.get(q.id)?.ranges ?? []),
      files: this.attachmentsFor(q),
    };
  }

  /** How many of an exam's questions have notes of any kind. */
  notedCount(examId: string): number {
    let n = 0;
    for (const q of this.questionsOf(examId)) if (hasNotes(this.notesOn(q))) n++;
    return n;
  }

  coursesOf(examId: string): Course[] {
    return this.coursesByExam.get(examId) ?? [];
  }

  themesOf(courseId: string): CourseTheme[] {
    return this.themesByCourse.get(courseId) ?? [];
  }

  videosOf(courseId: string): Video[] {
    return this.videosByCourse.get(courseId) ?? [];
  }

  /** Whether there are notes (typed or handwritten) on a whole exam. */
  hasExamNote(examId: string): boolean {
    const n = this.examNotes.get(examId);
    return !!n && (n.strokes.length > 0 || !!n.text?.trim());
  }

  /** Whether there are notes (typed or handwritten) on a course or video. */
  hasCourseNote(id: string): boolean {
    const n = this.courseNotes.get(id);
    return !!n && (n.strokes.length > 0 || !!n.text?.trim());
  }

  // ---- writes --------------------------------------------------------

  async saveExam(e: Exam): Promise<void> {
    await this.put('exams', [e]);
  }

  /** Deletes an exam with everything in it. */
  async deleteExam(e: Exam): Promise<void> {
    const mine = <T extends BaseRecord & { examId: string }>(list: T[]) => list.filter((r) => r.examId === e.id && !r.deleted);
    await this.remove('questions', mine(this.data.questions));
    await this.remove('sets', mine(this.data.sets));
    await this.remove('notes', mine(this.data.notes));
    await this.remove('marks', mine(this.data.marks));
    await this.remove('ink', mine(this.data.ink));
    await this.remove('progress', mine(this.data.progress));
    await this.remove('links', mine(this.data.links));
    await this.remove('linkGroups', mine(this.data.linkGroups));
    await this.remove('plans', mine(this.data.plans));
    await this.remove('pdfNotes', mine(this.data.pdfNotes));
    await this.remove('courseNotes', mine(this.data.courseNotes));
    await this.remove('videos', mine(this.data.videos));
    await this.remove('courseThemes', mine(this.data.courseThemes));
    await this.remove('courses', mine(this.data.courses));
    await this.remove('examNotes', mine(this.data.examNotes));
    await this.deleteAttachments(mine(this.data.files));
    const session = this.sessions.get(e.id);
    if (session) await this.remove('sessions', [session]);
    await this.remove('exams', [e]);
  }

  async saveSet(s: QuestionSet): Promise<void> {
    await this.put('sets', [s]);
  }

  async deleteSet(s: QuestionSet): Promise<void> {
    const qs = this.data.questions.filter((q) => q.setId === s.id && !q.deleted);
    const ids = new Set(qs.map((q) => q.id));
    await this.remove('links', this.data.links.filter((l) => l.questionId && ids.has(l.questionId) && !l.deleted));
    await this.deleteAttachments(this.data.files.filter((f) => !!f.questionId && ids.has(f.questionId) && !f.deleted));
    await this.remove('questions', qs);
    await this.remove('sets', [s]);
  }

  async saveQuestion(q: Question): Promise<void> {
    await this.put('questions', [q]);
  }

  async deleteQuestion(q: Question): Promise<void> {
    await this.remove('links', this.data.links.filter((l) => l.questionId === q.id && !l.deleted));
    await this.deleteAttachments(this.data.files.filter((f) => f.questionId === q.id && !f.deleted));
    await this.remove('questions', [q]);
  }

  async applyImport(r: ImportRecords): Promise<void> {
    if (r.exam) await this.put('exams', [r.exam]);
    await this.put('sets', r.sets);
    await this.put('questions', r.questions);
    if (r.removed.length) await this.remove('questions', r.removed);
  }

  async saveNote(q: Question, text: string): Promise<void> {
    const existing = this.notes.get(q.id);
    if ((existing?.text ?? '') === text) return;
    const note: Note = existing ? { ...existing, text } : { id: q.id, examId: q.examId, createdAt: '', updatedAt: '', text };
    await this.put('notes', [note]);
  }

  async saveMarks(q: Question, ranges: Marks['ranges']): Promise<void> {
    const existing = this.marks.get(q.id);
    await this.put('marks', [existing ? { ...existing, ranges } : { id: q.id, examId: q.examId, createdAt: '', updatedAt: '', ranges }]);
  }

  async saveInk(q: Question, area: Ink['area'], patch: Pick<Ink, 'strokes'> & Partial<Pick<Ink, 'height' | 'width' | 'style'>>): Promise<void> {
    const id = `${q.id}.${area}`;
    const existing = this.ink.get(id);
    await this.put('ink', [existing ? { ...existing, ...patch } : { id, examId: q.examId, questionId: q.id, area, createdAt: '', updatedAt: '', ...patch }]);
  }

  async saveAttachments(list: Attachment[]): Promise<void> {
    await this.put('files', list);
  }

  /** What an HTML page saved (see pages.ts), kept on its file's record. */
  async savePageState(fileId: string, pageState: PageState): Promise<void> {
    const file = this.filesById.get(fileId);
    if (!file || JSON.stringify(file.pageState ?? {}) === JSON.stringify(pageState)) return;
    await this.put('files', [{ ...file, pageState }]);
  }

  /** Deletes files: the records sync as deletions (the next sync removes them from the repo). */
  async deleteAttachments(list: Attachment[]): Promise<void> {
    if (!list.length) return;
    const ids = new Set(list.map((a) => a.id));
    await this.remove('pdfNotes', this.data.pdfNotes.filter((n) => ids.has(n.fileId) && !n.deleted));
    await this.remove('files', list);
    for (const a of list) await db.deleteBlob(a.id);
  }

  /** Saves your handwriting and/or typed note on a page of a PDF. */
  async savePdfNote(file: Attachment, page: number, patch: Partial<Pick<PdfNote, 'strokes' | 'text'>>): Promise<void> {
    const id = `${file.id}.${page}`;
    const existing = this.pdfNotesByFile.get(file.id)?.get(page);
    await this.put('pdfNotes', [existing ? { ...existing, ...patch } : { id, examId: file.examId, fileId: file.id, page, createdAt: '', updatedAt: '', strokes: [], ...patch }]);
  }

  async saveLink(l: Link): Promise<void> {
    await this.put('links', [l]);
  }

  async deleteLink(l: Link): Promise<void> {
    await this.remove('links', [l]);
  }

  async savePlan(p: StudyPlan): Promise<void> {
    await this.put('plans', [p]);
  }

  async deletePlan(p: StudyPlan): Promise<void> {
    await this.remove('plans', [p]);
  }

  /** Ticks study time off for a day (or unticks it). */
  async toggleDone(p: StudyPlan, date: string): Promise<void> {
    const done = p.done ?? [];
    await this.put('plans', [{ ...p, done: done.includes(date) ? done.filter((d) => d !== date) : [...done, date].sort() }]);
  }

  async saveLinkGroups(list: LinkGroup[]): Promise<void> {
    await this.put('linkGroups', list);
  }

  /** Deletes a group of links. Its links stay, outside any group. */
  async deleteLinkGroup(g: LinkGroup): Promise<void> {
    const members = this.data.links.filter((l) => l.groupId === g.id && !l.deleted);
    if (members.length) await this.put('links', members.map(({ groupId: _left, ...l }) => l));
    await this.remove('linkGroups', [g]);
  }

  async saveCourse(c: Course): Promise<void> {
    await this.put('courses', [c]);
  }

  /** Deletes a course with its themes, videos and your notes on them. */
  async deleteCourse(c: Course): Promise<void> {
    const mine = <T extends BaseRecord & { courseId: string }>(list: T[]) => list.filter((r) => r.courseId === c.id && !r.deleted);
    await this.remove('courseNotes', mine(this.data.courseNotes));
    await this.remove('videos', mine(this.data.videos));
    await this.remove('courseThemes', mine(this.data.courseThemes));
    await this.remove('courses', [c]);
  }

  async saveThemes(list: CourseTheme[]): Promise<void> {
    await this.put('courseThemes', list);
  }

  /** Deletes a theme with its videos and your notes on them. */
  async deleteTheme(t: CourseTheme): Promise<void> {
    const videos = this.data.videos.filter((v) => v.themeId === t.id && !v.deleted);
    const ids = new Set(videos.map((v) => v.id));
    await this.remove('courseNotes', this.data.courseNotes.filter((n) => ids.has(n.id) && !n.deleted));
    await this.remove('videos', videos);
    await this.remove('courseThemes', [t]);
  }

  async saveVideos(list: Video[]): Promise<void> {
    await this.put('videos', list);
  }

  /** Deletes a video and your notes on it. */
  async deleteVideo(v: Video): Promise<void> {
    const note = this.courseNotes.get(v.id);
    if (note) await this.remove('courseNotes', [note]);
    await this.remove('videos', [v]);
  }

  async setVideoStatus(v: Video, status: VideoStatus): Promise<void> {
    const current = this.videosById.get(v.id) ?? v;
    if ((current.status ?? 'todo') === status) return;
    await this.put('videos', [{ ...current, status }]);
  }

  /** Saves your typed note and/or handwriting on a course or one of its videos. */
  async saveCourseNote(on: CourseNote['on'], target: { id: string; examId: string; courseId: string }, patch: Partial<Pick<CourseNote, 'text' | 'strokes' | 'height' | 'width'>>): Promise<void> {
    const existing = this.courseNotes.get(target.id);
    if (existing && Object.entries(patch).every(([k, v]) => existing[k as keyof CourseNote] === v)) return;
    // Leaving an empty note box keeps nothing (More space on an empty page is kept: you asked for it).
    if (!existing && Object.keys(patch).length === 1 && !patch.text?.trim()) return;
    await this.put('courseNotes', [existing ? { ...existing, ...patch } : { id: target.id, examId: target.examId, courseId: target.courseId, on, createdAt: '', updatedAt: '', strokes: [], ...patch }]);
  }

  /** Saves your typed note and/or handwriting on a whole exam. */
  async saveExamNote(examId: string, patch: Partial<Pick<ExamNote, 'text' | 'strokes' | 'height' | 'width'>>): Promise<void> {
    const existing = this.examNotes.get(examId);
    if (existing && Object.entries(patch).every(([k, v]) => existing[k as keyof ExamNote] === v)) return;
    // Leaving an empty note box keeps nothing (More space on an empty page is kept: you asked for it).
    if (!existing && Object.keys(patch).length === 1 && 'text' in patch && !patch.text?.trim()) return;
    await this.put('examNotes', [existing ? { ...existing, ...patch } : { id: examId, examId, createdAt: '', updatedAt: '', strokes: [], ...patch }]);
  }

  async saveProgress(p: Progress): Promise<void> {
    await this.put('progress', [p]);
  }

  async toggleFlag(q: Question): Promise<void> {
    const p = this.progress.get(q.id);
    await this.put('progress', [p ? { ...p, flagged: !p.flagged } : { id: q.id, examId: q.examId, createdAt: '', updatedAt: '', attempts: 0, right: 0, flagged: true }]);
  }

  /**
   * Starts studying a list of questions. `key` names a selection studied in order: the question
   * you are on is kept for it, so studying it again carries on there. Kept places of other
   * selections are carried over.
   */
  async startSession(examId: string, s: { ids: string[]; index: number; label: string; key?: string }): Promise<void> {
    const old = this.sessions.get(examId);
    const now = nowIso();
    const resume = { ...old?.resume };
    if (s.key) resume[s.key] = s.ids[s.index] ?? '';
    const session: Session = { id: examId, createdAt: old?.createdAt ?? now, updatedAt: now, ids: s.ids, index: s.index, label: s.label };
    if (s.key) session.key = s.key;
    if (Object.keys(resume).length) session.resume = resume;
    await this.put('sessions', [session]);
  }

  /** Moves to another question of the session (for a selection in order, also where to carry on). */
  async moveSession(s: Session, index: number): Promise<void> {
    await this.put('sessions', [{ ...s, index, ...(s.key ? { resume: { ...s.resume, [s.key]: s.ids[index] } } : {}) }]);
  }

  /** Finished a selection in order: next time it starts from the beginning. */
  async finishSession(s: Session): Promise<void> {
    if (s.key) await this.put('sessions', [{ ...s, resume: { ...s.resume, [s.key]: '' } }]);
  }

  async saveSettings(patch: Partial<Settings>): Promise<void> {
    await this.put('settings', [{ ...this.settings, ...patch, id: 'settings' }]);
  }
}

export const store = new Store();
