import type { FontKey, TextStyle, ThemeKey } from './appearance';

// Data model. Every record has id, createdAt, updatedAt and an optional
// `deleted` tombstone so deletions sync between devices.

export const APP_ID = 'study-log';
/** Version of the data files. Older app versions refuse newer data instead of dropping it. */
export const SCHEMA = 1;

export interface BaseRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  deleted?: boolean;
}

export interface Exam extends BaseRecord {
  name: string;
  order: number;
  /** The exam's date (YYYY-MM-DD, local), for the countdown. */
  examDate?: string;
  /** Its start time (HH:MM, local), if known. */
  examTime?: string;
}

/** A group of questions within an exam, usually one sheet or CSV file. */
export interface QuestionSet extends BaseRecord {
  examId: string;
  name: string;
  order: number;
}

export interface Question extends BaseRecord {
  examId: string;
  setId: string;
  /** The question's number or id in the source file ("Q#"). Used to match updated files. */
  qid: string;
  /** Position within its set. */
  order: number;
  topic: string;
  text: string;
  options: string[];
  /** Indexes into `options`. More than one means "choose N". */
  correct: number[];
  explanation: string;
  reference: string;
  /** Imported with a problem (e.g. the correct answer didn't match an option). */
  needsReview?: boolean;
}

/** The typed note on a question. id = question id. */
export interface Note extends BaseRecord {
  examId: string;
  text: string;
}

/** Where a highlight sits: the question text, the explanation, or option n. */
export type MarkField = 'q' | 'e' | `o${number}`;

export interface MarkRange {
  f: MarkField;
  /** Character offsets in that field's text, end exclusive. */
  s: number;
  e: number;
}

/** Text highlights on a question. id = question id. */
export interface Marks extends BaseRecord {
  examId: string;
  ranges: MarkRange[];
}

export type InkTool = 'pen' | 'marker';
export type InkColor = 'ink' | 'blue' | 'red' | 'green' | 'yellow' | 'pink';

export interface Stroke {
  tool: InkTool;
  color: InkColor;
  /** Pen size in page units. */
  size: number;
  /** Flat list: x, y, pressure, x, y, pressure… in page units (the page is PAGE_WIDTH wide). */
  pts: number[];
}

/** Handwriting on a question: over the question itself ("page") or on its memo pad. id = `${questionId}.page|memo`. */
export interface Ink extends BaseRecord {
  examId: string;
  questionId: string;
  area: 'page' | 'memo';
  strokes: Stroke[];
  /** Memo pad height in page units. */
  height?: number;
  /** Memo pad width in page units (memos made before it was stored are PAGE_WIDTH wide). */
  width?: number;
  /** Handwriting on a question: the text style it was written on, kept so it stays on the same words. */
  style?: TextStyle;
}

/**
 * A screenshot or other file attached to a question. This record syncs like the rest of your
 * data; the file itself is kept on each device and in the data repo at `path`.
 */
export interface Attachment extends BaseRecord {
  examId: string;
  /** The question it's attached to; none for the exam's own documents (its PDFs). */
  questionId?: string;
  /** File name as shown. */
  name: string;
  /** MIME type, e.g. image/jpeg or application/pdf. */
  type: string;
  /** Size in bytes. */
  size: number;
  /** Where the file is in the data repo: exams/<exam>/files/<id>.<ext> */
  path: string;
  width?: number;
  height?: number;
  order: number;
  /** An HTML page's own title (its <title>), shown instead of the file name. */
  title?: string;
  /** What an HTML page saved, e.g. your answers on its quiz (see pages.ts). */
  pageState?: PageState;
}

/** What an HTML page keeps between visits. */
export interface PageState {
  /** What the page gave window.claude.hot.snapshot (pages made with Claude keep their state with it). */
  hot?: unknown;
  /** What the page keeps in localStorage. */
  local?: Record<string, string>;
}

/** A link to a web page, Google Doc or Sheet, PDF… on a question, or on the whole exam when questionId is empty. */
export interface Link extends BaseRecord {
  examId: string;
  questionId?: string;
  url: string;
  title: string;
  order: number;
  /** The group it's in (links for the whole exam only). */
  groupId?: string;
}

/** A named group of an exam's links, e.g. "Official docs". Links join it with groupId. */
export interface LinkGroup extends BaseRecord {
  examId: string;
  name: string;
  order: number;
}

/** A video course for an exam, e.g. a Udemy course or a YouTube playlist. Its videos are in themes. */
export interface Course extends BaseRecord {
  examId: string;
  title: string;
  /** The course's own page (optional): opened for videos that have no link of their own. */
  url: string;
  order: number;
}

/** A theme (section) of a course. Its videos join it with themeId. */
export interface CourseTheme extends BaseRecord {
  examId: string;
  courseId: string;
  title: string;
  order: number;
}

/** Where you are with a video. Missing = not started. */
export type VideoStatus = 'todo' | 'doing' | 'done' | 'again' | 'skip';

/** One video of a course, in a theme. */
export interface Video extends BaseRecord {
  examId: string;
  courseId: string;
  themeId: string;
  title: string;
  /** Its page on YouTube, Udemy… (may be empty: the course's link is opened instead). */
  url: string;
  /** Position within its theme. */
  order: number;
  status?: VideoStatus;
}

/** Your notes on a course or one of its videos: typed and handwritten. id = the course's or video's id. */
export interface CourseNote extends BaseRecord {
  examId: string;
  courseId: string;
  /** What the notes are on: the course itself or one of its videos. */
  on: 'course' | 'video';
  text?: string;
  strokes: Stroke[];
  /** Height of the handwriting pad, in page units. */
  height?: number;
  /** Width of the handwriting pad, in page units. */
  width?: number;
}

/** Your notes on a whole exam: typed (Markdown) and handwritten. id = the exam's id. */
export interface ExamNote extends BaseRecord {
  examId: string;
  text?: string;
  strokes: Stroke[];
  /** Height of the handwriting pad, in page units. */
  height?: number;
  /** Width of the handwriting pad, in page units. */
  width?: number;
}

/** Width of a PDF page in page units: notes written on it are stored in these units. */
export const PDF_PAGE_WIDTH = 800;

/** Your notes on one page of a PDF: handwriting and a typed note. id = `${fileId}.${page}`. */
export interface PdfNote extends BaseRecord {
  examId: string;
  /** The PDF (an attached file). */
  fileId: string;
  /** Page number, from 1. */
  page: number;
  /** In page units: the page is PDF_PAGE_WIDTH wide. */
  strokes: Stroke[];
  text?: string;
}

/** Time you plan to study: once, or every week on some days. Dates and times are local. */
export interface StudyPlan extends BaseRecord {
  examId: string;
  /** What to study, e.g. "Practice exam 3" (empty: just the exam). */
  title: string;
  /** The day (the first one, when it repeats), YYYY-MM-DD. */
  date: string;
  /** HH:MM. */
  start: string;
  end: string;
  /** Repeats every week on these days (0 = Sunday … 6 = Saturday); all seven = every day. */
  days?: number[];
  /** The last day it repeats, YYYY-MM-DD (no end when missing). */
  until?: string;
  note?: string;
  /** The days you ticked it off, YYYY-MM-DD. */
  done?: string[];
}

/** One answer you gave: when, which options (0-based) and whether it was right. */
export interface Answer {
  at: string;
  chosen: number[];
  right: boolean;
}

/** What happened when you answered a question. id = question id. */
export interface Progress extends BaseRecord {
  examId: string;
  attempts: number;
  right: number;
  last?: 'right' | 'wrong';
  lastAt?: string;
  flagged?: boolean;
  /** Your answers, oldest first (the latest 100). Answers from before these were kept only count in attempts and right. */
  history?: Answer[];
}

/** The study session in progress for an exam, so any device can continue it. id = exam id. */
export interface Session extends BaseRecord {
  ids: string[];
  index: number;
  label: string;
  /** Studying a selection in order: which one (see selectionKey), so studying it again carries on. */
  key?: string;
  /** For each selection studied in order: the question you were on ("" = start from the beginning). Kept across sessions. */
  resume?: Record<string, string>;
}

export type Theme = ThemeKey;

export interface Settings extends BaseRecord {
  theme: Theme;
  /** Reading font (questions, answers, explanations, notes). Missing = the original look. */
  font?: FontKey;
}

export interface Collections {
  exams: Exam[];
  sets: QuestionSet[];
  questions: Question[];
  notes: Note[];
  marks: Marks[];
  ink: Ink[];
  progress: Progress[];
  sessions: Session[];
  settings: Settings[];
  links: Link[];
  files: Attachment[];
  linkGroups: LinkGroup[];
  plans: StudyPlan[];
  pdfNotes: PdfNote[];
  courses: Course[];
  courseThemes: CourseTheme[];
  videos: Video[];
  courseNotes: CourseNote[];
  examNotes: ExamNote[];
}

export type CollectionName = keyof Collections;

export const COLLECTION_NAMES: CollectionName[] = ['exams', 'sets', 'questions', 'notes', 'marks', 'ink', 'progress', 'sessions', 'settings', 'links', 'files', 'linkGroups', 'plans', 'pdfNotes', 'courses', 'courseThemes', 'videos', 'courseNotes', 'examNotes'];

/** Width of a question page in page units on phones (and before wide pages). Handwriting is stored in these units. */
export const PAGE_WIDTH = 440;

/** Width of a question page on iPads and computers: as wide as Clean mode, in every mode. */
export const WIDE_PAGE_WIDTH = 680;

/** Width of a new memo pad in page units: wide, so it fills an iPad screen. */
export const MEMO_WIDTH = 900;
