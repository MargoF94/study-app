import { expect, test } from 'vitest';
import {
  courseOutline,
  courseProgress,
  courseSite,
  courseTitleFromUrl,
  nextVideo,
  parseLines,
  parseVideoLines,
  placeVideo,
  progressText,
  splitLine,
  statusOf,
  udemyAppLink,
  udemyCourseNumber,
  udemyLectureNumber,
  videoSite,
  videoTitle,
  youtubeEmbed,
  youtubeId,
  youtubeStart,
} from '../src/lib/courses';
import { isAppleMobile } from '../src/lib/util';
import { emptyCollections, isDataPath, parseFile, toFiles } from '../src/lib/merge';
import { commitMessage } from '../src/lib/sync.svelte';
import type { CourseTheme, Video, VideoStatus } from '../src/lib/types';

const T = '2026-12-14T00:00:00.000Z';
const theme = (id: string, order: number): CourseTheme => ({ id, createdAt: T, updatedAt: T, examId: 'e1', courseId: 'c1', title: `Theme ${id}`, order });
const video = (id: string, themeId: string, order: number, status?: VideoStatus, url = ''): Video => ({ id, createdAt: T, updatedAt: T, examId: 'e1', courseId: 'c1', themeId, title: `Video ${id}`, url, order, ...(status ? { status } : {}) });

test('YouTube video ids come from every kind of address', () => {
  const id = 'dQw4w9WgXcQ';
  for (const u of [
    `https://www.youtube.com/watch?v=${id}`,
    `https://m.youtube.com/watch?v=${id}&list=PL123&index=2`,
    `https://youtu.be/${id}?si=abc`,
    `https://www.youtube.com/embed/${id}`,
    `https://www.youtube.com/shorts/${id}`,
    `https://www.youtube.com/live/${id}?feature=share`,
    `https://www.youtube-nocookie.com/embed/${id}`,
  ]) {
    expect(youtubeId(u), u).toBe(id);
  }
  expect(youtubeId('https://www.youtube.com/playlist?list=PL123')).toBeNull();
  expect(youtubeId('https://www.youtube.com/watch?v=short')).toBeNull();
  expect(youtubeId('https://vimeo.com/123')).toBeNull();
  expect(youtubeId('not a link')).toBeNull();
});

test('YouTube start times', () => {
  expect(youtubeStart('https://youtu.be/dQw4w9WgXcQ?t=90')).toBe(90);
  expect(youtubeStart('https://youtu.be/dQw4w9WgXcQ?t=90s')).toBe(90);
  expect(youtubeStart('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1h2m3s')).toBe(3723);
  expect(youtubeStart('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s')).toBe(90);
  expect(youtubeStart('https://www.youtube.com/watch?v=dQw4w9WgXcQ#t=45')).toBe(45);
  expect(youtubeStart('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(0);
  expect(youtubeStart('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=soon')).toBe(0);
});

test('YouTube videos play from the privacy-enhanced player, at their start time', () => {
  const src = youtubeEmbed('https://youtu.be/dQw4w9WgXcQ?t=75')!;
  expect(src.startsWith('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?')).toBe(true);
  const q = new URL(src).searchParams;
  expect(q.get('start')).toBe('75');
  expect(q.get('playsinline')).toBe('1');
  expect(youtubeEmbed('https://www.udemy.com/course/x/learn/lecture/1')).toBeNull();
});

test('sites: YouTube, Udemy (also Udemy Business), anything else', () => {
  expect(videoSite('https://youtu.be/dQw4w9WgXcQ').site).toBe('youtube');
  expect(videoSite('https://www.udemy.com/course/x/learn/lecture/123#overview')).toMatchObject({ site: 'udemy', label: 'Udemy' });
  expect(videoSite('https://acme.udemy.com/course/x/').site).toBe('udemy');
  expect(videoSite('https://notudemy.com/x').site).toBe('web');
  expect(videoSite('https://trailhead.salesforce.com/x')).toMatchObject({ site: 'web', label: 'trailhead.salesforce.com' });
  expect(courseSite({ url: '' }, [{ url: '' }, { url: 'https://youtu.be/dQw4w9WgXcQ' }])).toBe('youtube');
  expect(courseSite({ url: 'https://www.udemy.com/course/x/' }, [{ url: 'https://youtu.be/dQw4w9WgXcQ' }])).toBe('udemy');
  expect(courseSite({ url: '' }, [])).toBe('web');
});

test('Udemy app links: the course number from its My learning link, with the lecture when known', () => {
  const myLearning = 'https://www.udemy.com/course-dashboard-redirect/?course_id=3142166';
  expect(udemyCourseNumber(myLearning)).toBe('3142166');
  expect(udemyCourseNumber('https://acme.udemy.com/course-dashboard-redirect/?course_id=42')).toBe('42');
  expect(udemyCourseNumber('https://www.udemy.com/course/x/learn/null?%24deeplink_path=udemy%3A%2F%2Fdiscover%3FcourseId%3D4826478')).toBe('4826478');
  // An ordinary course address doesn't have it; other sites don't count.
  expect(udemyCourseNumber('https://www.udemy.com/course/salesforce-mc-next/')).toBeNull();
  expect(udemyCourseNumber('https://lms.example.com/view?course_id=12')).toBeNull();
  expect(udemyCourseNumber('')).toBeNull();

  const lecture = 'https://www.udemy.com/course/salesforce-mc-next/learn/lecture/36912345#overview';
  expect(udemyLectureNumber(lecture)).toBe('36912345');
  expect(udemyLectureNumber('https://example.com/lecture/5')).toBeNull();
  expect(udemyAppLink(lecture, myLearning)).toBe('udemy://discover?courseId=3142166&lectureId=36912345');
  // A video without a link of its own opens the course.
  expect(udemyAppLink(myLearning, myLearning)).toBe('udemy://discover?courseId=3142166');
  expect(udemyAppLink(myLearning)).toBe('udemy://discover?courseId=3142166');
  // Without Udemy's number for the course, the web page opens instead.
  expect(udemyAppLink(lecture, 'https://www.udemy.com/course/salesforce-mc-next/')).toBeNull();
  expect(udemyAppLink(lecture)).toBeNull();
  expect(udemyAppLink('https://youtu.be/dQw4w9WgXcQ', myLearning)).toBeNull();
  expect(udemyAppLink('', myLearning)).toBeNull();
});

test('iPhones and iPads, also iPads that say they are Macs', () => {
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
  expect(isAppleMobile(mac, 5)).toBe(true); // an iPad
  expect(isAppleMobile(mac, 0)).toBe(false); // a Mac
  expect(isAppleMobile('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148', 5)).toBe(true);
  expect(isAppleMobile('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148', 5)).toBe(true);
  expect(isAppleMobile('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', 10)).toBe(false);
  expect(isAppleMobile('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36', 5)).toBe(false);
});

test('titles fall back to something from the address', () => {
  expect(videoTitle({ title: '  Intro ', url: '' })).toBe('Intro');
  expect(videoTitle({ title: '', url: 'https://youtu.be/dQw4w9WgXcQ' })).toBe('YouTube video');
  expect(videoTitle({ title: '', url: 'https://www.udemy.com/course/x/learn/lecture/4567#overview' })).toBe('Udemy lecture 4567');
  expect(videoTitle({ title: '', url: 'https://www.example.com/talk/' })).toBe('example.com/talk');
  expect(videoTitle({ title: '', url: '' })).toBe('Untitled video');
  expect(courseTitleFromUrl('https://www.udemy.com/course/salesforce-marketing-cloud-next/?couponCode=X')).toBe('Salesforce marketing cloud next');
  expect(courseTitleFromUrl('https://www.youtube.com/playlist?list=PL1')).toBe('');
  expect(courseTitleFromUrl('https://www.udemy.com/course/%E0%A4%A/')).toBe('%E0%A4%A');
});

test('pasted lines: a title, a link, or both, in either order', () => {
  expect(splitLine('1. Welcome https://youtu.be/dQw4w9WgXcQ')).toEqual({ title: '1. Welcome', url: 'https://youtu.be/dQw4w9WgXcQ' });
  expect(splitLine('https://youtu.be/dQw4w9WgXcQ - Welcome')).toEqual({ title: 'Welcome', url: 'https://youtu.be/dQw4w9WgXcQ' });
  expect(splitLine('Welcome\thttps://www.youtube.com/watch?v=dQw4w9WgXcQ')).toEqual({ title: 'Welcome', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });
  expect(splitLine('Intro (https://youtu.be/dQw4w9WgXcQ).')).toEqual({ title: 'Intro', url: 'https://youtu.be/dQw4w9WgXcQ' });
  expect(splitLine('Without https: youtu.be/dQw4w9WgXcQ')).toEqual({ title: 'Without https', url: 'https://youtu.be/dQw4w9WgXcQ' });
  expect(splitLine('Lecture www.udemy.com/course/x/learn/lecture/12')).toEqual({ title: 'Lecture', url: 'https://www.udemy.com/course/x/learn/lecture/12' });
  expect(splitLine('Section 3: Segments')).toEqual({ title: 'Section 3: Segments', url: '' });
  expect(splitLine('日本語のタイトル https://youtu.be/dQw4w9WgXcQ')).toEqual({ title: '日本語のタイトル', url: 'https://youtu.be/dQw4w9WgXcQ' });
  const pasted = parseVideoLines('\n 1. Welcome \r\nhttps://youtu.be/dQw4w9WgXcQ\n\n  \n3. Data streams https://www.udemy.com/course/x/learn/lecture/3\n');
  expect(pasted).toEqual([
    { title: '1. Welcome', url: '' },
    { title: '', url: 'https://youtu.be/dQw4w9WgXcQ' },
    { title: '3. Data streams', url: 'https://www.udemy.com/course/x/learn/lecture/3' },
  ]);
  expect(parseVideoLines(Array.from({ length: 600 }, (_, i) => `Video ${i}`).join('\n'))).toHaveLength(500);
  expect(parseLines(' Section 1:   Intro \n\nSection 2 ', 160)).toEqual(['Section 1: Intro', 'Section 2']);
});

test('a course: themes in order, each with its videos; videos whose theme went come last', () => {
  const themes = [theme('t1', 0), theme('t2', 1)];
  const videos = [video('a', 't1', 0), video('b', 't2', 0), video('c', 't1', 1), video('x', 'gone', 0)];
  const outline = courseOutline(themes, videos);
  expect(outline.map((p) => [p.theme?.id ?? null, p.videos.map((v) => v.id)])).toEqual([
    ['t1', ['a', 'c']],
    ['t2', ['b']],
    [null, ['x']],
  ]);
});

test('progress counts done videos out of those not skipped; next is the one in progress, else the first not started', () => {
  const list = [video('a', 't', 0, 'done'), video('b', 't', 1, 'skip'), video('c', 't', 2), video('d', 't', 3, 'again'), video('e', 't', 4, 'doing')];
  const p = courseProgress(list);
  expect(p).toMatchObject({ total: 5, done: 1, skip: 1, todo: 1, again: 1, doing: 1, counted: 4, pct: 25 });
  expect(progressText(p)).toBe('1 of 4 done · 1 in progress · 1 to watch again · 1 skipped');
  expect(nextVideo(list)?.id).toBe('e');
  expect(nextVideo(list.filter((v) => v.id !== 'e'))?.id).toBe('c');
  expect(nextVideo([video('a', 't', 0, 'done'), video('d', 't', 1, 'again')])?.id).toBe('d');
  expect(nextVideo([video('a', 't', 0, 'done')])).toBeUndefined();
  expect(progressText(courseProgress([]))).toBe('No videos yet');
  expect(statusOf({ status: 'nonsense' as VideoStatus })).toBe('todo');
});

test('placing a video: first, after another, or at the end', () => {
  const list = [video('a', 't', 0), video('b', 't', 1), video('c', 't', 2)];
  const ids = (l: Video[]) => l.map((v) => `${v.id}${v.order}`).join(' ');
  expect(ids(placeVideo(list, list[2], null))).toBe('c0 a1 b2');
  expect(ids(placeVideo(list, list[0], 'b'))).toBe('b0 a1 c2');
  expect(ids(placeVideo(list, video('n', 't', 0), 'c'))).toBe('a0 b1 c2 n3');
  expect(ids(placeVideo(list, video('n', 't', 0), 'missing'))).toBe('a0 b1 c2 n3');
});

test('courses sync in each exam’s courses.json; notes in course-notes/<course>.json', () => {
  const c = emptyCollections();
  c.courses = [{ id: 'c1', createdAt: T, updatedAt: T, examId: 'e1', title: 'Course', url: 'https://www.udemy.com/course/x/', order: 0 }];
  c.courseThemes = [theme('t1', 0)];
  c.videos = [video('v1', 't1', 0, 'done', 'https://youtu.be/dQw4w9WgXcQ')];
  c.courseNotes = [
    { id: 'c1', createdAt: T, updatedAt: T, examId: 'e1', courseId: 'c1', on: 'course', text: 'About the course', strokes: [] },
    { id: 'v1', createdAt: T, updatedAt: T, examId: 'e1', courseId: 'c1', on: 'video', strokes: [{ tool: 'pen', color: 'ink', size: 2.2, pts: [1, 2, 0.5] }], height: 540, width: 900 },
  ];
  const files = toFiles(c);
  expect(isDataPath('exams/e1/courses.json')).toBe(true);
  expect(isDataPath('exams/e1/course-notes/c1.json')).toBe(true);
  const main = parseFile(files.get('exams/e1/courses.json')!);
  expect(main.courses).toEqual(c.courses);
  expect(main.courseThemes).toEqual(c.courseThemes);
  expect(main.videos).toEqual(c.videos);
  expect(parseFile(files.get('exams/e1/course-notes/c1.json')!).courseNotes).toEqual(c.courseNotes);
  // Nothing about courses goes in the files older versions of the app rewrite.
  expect(files.get('exams/e1/links.json')).toBeUndefined();
  expect(files.get('study.json')).not.toContain('courses');
  expect(commitMessage('exams/e1/courses.json')).toBe('Update video courses');
  expect(commitMessage('exams/e1/course-notes/c1.json')).toBe('Update notes on videos');
});
