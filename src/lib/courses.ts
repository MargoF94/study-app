// Video courses: course > themes > videos. Which site a video is on (YouTube, Udemy…), playing
// YouTube videos in the app, adding several videos at once, and how far you are in a course.
import { cleanUrl, isWebUrl, linkTitle } from './links';
import type { CourseTheme, Video, VideoStatus } from './types';

export const VIDEO_STATUSES: { key: VideoStatus; label: string }[] = [
  { key: 'todo', label: 'Not started' },
  { key: 'doing', label: 'In progress' },
  { key: 'done', label: 'Done' },
  { key: 'again', label: 'Watch again' },
  { key: 'skip', label: 'Skipped' },
];

export const STATUS_LABEL = Object.fromEntries(VIDEO_STATUSES.map((s) => [s.key, s.label])) as Record<VideoStatus, string>;

export const statusOf = (v: Pick<Video, 'status'>): VideoStatus => (v.status && v.status in STATUS_LABEL ? v.status : 'todo');

/** Names are kept short enough to fit a heading. */
export const COURSE_TITLE_MAX = 200;
export const THEME_TITLE_MAX = 160;
export const VIDEO_TITLE_MAX = 300;
/** Most videos added in one go. */
export const MAX_PASTED = 500;

export type VideoSiteKind = 'youtube' | 'udemy' | 'web';

export interface VideoSite {
  site: VideoSiteKind;
  /** "YouTube", "Udemy", or the website. */
  label: string;
  host: string;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function videoSite(url: string): VideoSite {
  const host = hostOf(url);
  if (/(^|\.)youtube(-nocookie)?\.com$|^youtu\.be$/.test(host)) return { site: 'youtube', label: 'YouTube', host };
  // Udemy, and Udemy Business (<company>.udemy.com).
  if (/(^|\.)udemy\.com$/.test(host)) return { site: 'udemy', label: 'Udemy', host };
  return { site: 'web', label: host, host };
}

/** The site a course is on: its own link's, else its first video's on YouTube or Udemy. */
export function courseSite(course: { url: string }, videos: { url: string }[]): VideoSiteKind {
  for (const url of [course.url, ...videos.map((v) => v.url)]) {
    const { site } = videoSite(url);
    if (site !== 'web') return site;
  }
  return 'web';
}

/** A Udemy course's name from its address (udemy.com/course/<name>/…), as a first guess. */
export function courseTitleFromUrl(url: string): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return '';
  }
  if (videoSite(url).site !== 'udemy') return '';
  let slug = u.pathname.match(/^\/course\/([^/]+)/)?.[1] ?? '';
  try {
    slug = decodeURIComponent(slug);
  } catch {
    /* keep it as it is */
  }
  const words = slug.replace(/[-_]+/g, ' ').trim();
  return words ? (words[0].toUpperCase() + words.slice(1)).slice(0, COURSE_TITLE_MAX) : '';
}

/**
 * Udemy's number for a course, from a Udemy link that has it: the course's link in My learning on
 * udemy.com (…/course-dashboard-redirect/?course_id=1234567), or one of Udemy's app links
 * (…courseId=1234567). An ordinary course address (udemy.com/course/<name>/) doesn't have it.
 */
export function udemyCourseNumber(url: string): string | null {
  if (videoSite(url).site !== 'udemy') return null;
  let s = url;
  try {
    s = decodeURIComponent(url);
  } catch {
    /* keep it as it is */
  }
  return s.match(/[?&]course_?id=(\d+)/i)?.[1] ?? null;
}

/** A Udemy lecture's number, from its address (udemy.com/course/<name>/learn/lecture/1234567). */
export function udemyLectureNumber(url: string): string | null {
  return videoSite(url).site === 'udemy' ? (url.match(/\/lecture\/(\d+)/)?.[1] ?? null) : null;
}

/**
 * The Udemy app's own link to a course (the kind udemy.com itself uses: Udemy's web addresses
 * open the browser, not the app), with the lecture's number when there is one. `url` is the
 * Udemy link being opened: a video's, or the course's. Udemy's number for the course comes
 * from it or from the course's link. Null when the number isn't known.
 */
export function udemyAppLink(url: string, courseUrl = ''): string | null {
  if (videoSite(url).site !== 'udemy') return null;
  const course = udemyCourseNumber(url) ?? udemyCourseNumber(courseUrl);
  if (!course) return null;
  const lecture = udemyLectureNumber(url);
  return `udemy://discover?courseId=${course}${lecture ? `&lectureId=${lecture}` : ''}`;
}

/** The 11-character id of a YouTube video, from any of its addresses. */
export function youtubeId(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = u.pathname.split('/')[1] ?? null;
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (u.pathname === '/watch') id = u.searchParams.get('v');
    else id = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/]+)/)?.[1] ?? null;
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

/** Where a YouTube address starts the video, in seconds (t=90, t=1m30s, start=90). */
export function youtubeStart(url: string): number {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return 0;
  }
  const raw = (u.searchParams.get('t') ?? u.searchParams.get('start') ?? u.hash.match(/[#&]t=([^&]+)/)?.[1] ?? '').toLowerCase();
  if (/^\d+s?$/.test(raw)) return parseInt(raw, 10);
  const m = raw.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!raw || !m) return 0;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

/** The address of YouTube's player for a video, to play it inside the app. */
export function youtubeEmbed(url: string): string | null {
  const id = youtubeId(url);
  if (!id) return null;
  const q = new URLSearchParams({ autoplay: '1', playsinline: '1', rel: '0' });
  const start = youtubeStart(url);
  if (start) q.set('start', String(start));
  return `https://www.youtube-nocookie.com/embed/${id}?${q}`;
}

/** The title to show: yours, or something made from the address. */
export function videoTitle(v: { title: string; url: string }): string {
  const t = v.title.trim();
  if (t) return t;
  const { site } = videoSite(v.url);
  if (site === 'youtube') return 'YouTube video';
  if (site === 'udemy') {
    const lecture = udemyLectureNumber(v.url);
    return lecture ? `Udemy lecture ${lecture}` : 'Udemy video';
  }
  return v.url ? linkTitle({ title: '', url: v.url }) : 'Untitled video';
}

// A web address in a line of text: with https://, or a YouTube or Udemy address without it.
const URL_IN_TEXT = /\bhttps?:\/\/[^\s<>"]+|\b(?:www\.|m\.)?(?:youtube\.com|youtu\.be|(?:[a-z0-9-]+\.)?udemy\.com)\/[^\s<>"]*/i;

/** Splits a line into its web address (if it has one) and the rest, its title. */
export function splitLine(line: string): { title: string; url: string } {
  const m = line.match(URL_IN_TEXT);
  let title = line;
  let url = '';
  if (m && m.index !== undefined) {
    let u = m[0];
    // Punctuation after the address belongs to the sentence: "(https://youtu.be/x)."
    while (/[.,;:!?'\])}>]$/.test(u) && !(u.endsWith(')') && u.includes('('))) u = u.slice(0, -1);
    url = cleanUrl(u);
    title = line.slice(0, m.index) + ' ' + line.slice(m.index + m[0].length);
    if (!isWebUrl(url)) {
      url = '';
      title = line;
    }
  }
  title = title
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–—|:•·,;]+/, '')
    .replace(/[\s\-–—|:•·,;(\[]+$/, '')
    .trim()
    .slice(0, VIDEO_TITLE_MAX);
  return { title, url };
}

/** Videos pasted one per line: a title, a link, or both. Empty lines are left out. */
export function parseVideoLines(text: string): { title: string; url: string }[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map(splitLine)
    .filter((v) => v.title || v.url)
    .slice(0, MAX_PASTED);
}

/** Themes typed one per line. */
export function parseLines(text: string, max: number): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim().slice(0, max))
    .filter(Boolean)
    .slice(0, MAX_PASTED);
}

/**
 * A course's themes, each with its videos (both already in their order). Videos whose theme
 * was deleted (on another device, say) come last, under no theme, so they aren't lost.
 */
export function courseOutline(themes: CourseTheme[], videos: Video[]): { theme: CourseTheme | null; videos: Video[] }[] {
  const ids = new Set(themes.map((t) => t.id));
  const out: { theme: CourseTheme | null; videos: Video[] }[] = themes.map((theme) => ({ theme, videos: videos.filter((v) => v.themeId === theme.id) }));
  const lost = videos.filter((v) => !ids.has(v.themeId));
  if (lost.length) out.push({ theme: null, videos: lost });
  return out;
}

export interface CourseProgress {
  total: number;
  todo: number;
  doing: number;
  done: number;
  again: number;
  skip: number;
  /** Videos that count: all but the skipped ones. */
  counted: number;
  /** Done, out of the videos that count, 0–100. */
  pct: number;
}

export function courseProgress(videos: Video[]): CourseProgress {
  const p: CourseProgress = { total: videos.length, todo: 0, doing: 0, done: 0, again: 0, skip: 0, counted: 0, pct: 0 };
  for (const v of videos) p[statusOf(v)]++;
  p.counted = p.total - p.skip;
  p.pct = p.counted ? Math.round((p.done / p.counted) * 100) : 0;
  return p;
}

/** What to watch next (videos in course order): one in progress, else the first not started, else one to watch again. */
export function nextVideo(videos: Video[]): Video | undefined {
  const first = (s: VideoStatus) => videos.find((v) => statusOf(v) === s);
  return first('doing') ?? first('todo') ?? first('again');
}

/** A short summary: "3 of 12 done · 1 in progress". */
export function progressText(p: CourseProgress): string {
  if (!p.total) return 'No videos yet';
  const parts = [`${p.done} of ${p.counted} done`];
  if (p.doing) parts.push(`${p.doing} in progress`);
  if (p.again) parts.push(`${p.again} to watch again`);
  if (p.skip) parts.push(`${p.skip} skipped`);
  return parts.join(' · ');
}

/**
 * The title of a YouTube video, from YouTube (no sign-in, nothing about you is sent). Null when
 * it can't be had: offline, blocked, or a private video.
 */
export async function fetchYouTubeTitle(url: string, timeoutMs = 6000): Promise<string | null> {
  const id = youtubeId(url);
  if (!id || typeof fetch !== 'function') return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const watch = `https://www.youtube.com/watch?v=${id}`;
    const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watch)}`, {
      signal: ctl.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { title?: unknown };
    const title = typeof data.title === 'string' ? data.title.replace(/\s+/g, ' ').trim() : '';
    return title ? title.slice(0, VIDEO_TITLE_MAX) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * A theme's videos numbered again with `moved` put first (after = null) or after another of
 * them (at the end when that one isn't there).
 */
export function placeVideo(themeVideos: Video[], moved: Video, after: string | null): Video[] {
  const rest = themeVideos.filter((v) => v.id !== moved.id);
  const i = after === null ? -1 : rest.findIndex((v) => v.id === after);
  const at = after === null ? 0 : i < 0 ? rest.length : i + 1;
  return [...rest.slice(0, at), moved, ...rest.slice(at)].map((v, n) => ({ ...v, order: n }));
}
