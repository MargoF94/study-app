// Dates for exams and planned study time. They are kept as local dates and times, the way you'd
// write them in a diary ("2026-12-20", "19:00"), and turned into a countdown, days on a calendar,
// and calendar events: a Google Calendar link or an .ics file (Apple Calendar, Outlook, Google).

const pad2 = (n: number) => String(n).padStart(2, '0');

/** YYYY-MM-DD for a local date. */
export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** A local date and time from YYYY-MM-DD and HH:MM (midnight without a time). */
export function localDate(date: string, time = ''): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [h, min] = (time || '0:0').split(':').map(Number);
  return new Date(y, m - 1, d, h || 0, min || 0);
}

export function isDate(s: string | undefined): s is string {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return dateKey(localDate(s)) === s;
}

export function isTime(s: string | undefined): s is string {
  return !!s && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

export function addDays(date: string, n: number): string {
  const d = localDate(date);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

/** Whole days from one date to another (calendar days, so clock changes don't matter). */
export function daysBetween(from: string, to: string): number {
  const utc = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

/** 0 = Sunday … 6 = Saturday. */
export const weekday = (date: string) => localDate(date).getDay();

/** Minutes since midnight for HH:MM. */
export const minutesOf = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

/** HH:MM plus some minutes, round the clock. */
export function addMinutes(time: string, n: number): string {
  const m = (((minutesOf(time) + n) % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
}

// ---- exam date ------------------------------------------------------

export interface ExamWhen {
  examDate?: string;
  examTime?: string;
}

/** When the exam starts: its date at its time, or the start of the day when no time is set. */
export function examStart(e: ExamWhen): Date | null {
  return isDate(e.examDate) ? localDate(e.examDate, isTime(e.examTime) ? e.examTime : '') : null;
}

/** Where the exam is now: still ahead (with a countdown), today, or over. */
export function examPhase(e: ExamWhen, now: Date): 'none' | 'ahead' | 'today' | 'over' {
  const start = examStart(e);
  if (!start || !e.examDate) return 'none';
  const days = daysBetween(dateKey(now), e.examDate);
  if (days < 0) return 'over';
  if (now < start) return 'ahead';
  return days === 0 ? 'today' : 'over';
}

export interface Remaining {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

/** Time left until `target` (all zero once it has passed). */
export function remaining(target: Date, now: Date): Remaining {
  let s = Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000));
  const days = Math.floor(s / 86_400);
  s -= days * 86_400;
  const hours = Math.floor(s / 3600);
  s -= hours * 3600;
  const minutes = Math.floor(s / 60);
  return { days, hours, minutes, seconds: s - minutes * 60 };
}

/** "today", "tomorrow", "in 13 days", "yesterday", "3 days ago". */
export function relativeDay(days: number): string {
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

// ---- formatting -----------------------------------------------------

/** "Sat 20 Dec" (with the year when it isn't this year), in the device's language. */
export function formatDay(date: string, now = new Date(), long = false): string {
  const d = localDate(date);
  return d.toLocaleDateString(undefined, {
    weekday: long ? 'long' : 'short',
    day: 'numeric',
    month: long ? 'long' : 'short',
    ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  });
}

/** "9:00" or "9:00 AM", as the device shows times. */
export function formatTime(time: string): string {
  const [h, m] = time.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/** "December 2026". */
export function formatMonth(year: number, month: number): string {
  return new Date(year, month, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

/** Short weekday names, Sunday first ("Sun", "Mon"… or the device's language). */
export function weekdayNames(): string[] {
  return Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + i).toLocaleDateString(undefined, { weekday: 'short' }));
}

/** The weeks shown for a month: from the Sunday on or before the 1st to the Saturday on or after the last day. */
export function monthGrid(year: number, month: number): string[][] {
  const first = dateKey(new Date(year, month, 1));
  const last = dateKey(new Date(year, month + 1, 0));
  let day = addDays(first, -weekday(first));
  const weeks: string[][] = [];
  while (daysBetween(day, last) >= 0) {
    const week: string[] = [];
    for (let i = 0; i < 7; i++) {
      week.push(day);
      day = addDays(day, 1);
    }
    weeks.push(week);
  }
  return weeks;
}

// ---- repeating study time -------------------------------------------

/** A study time: on `date`, or every week on `days` (0 = Sunday) from `date` until `until`. */
export interface Repeat {
  date: string;
  days?: number[];
  until?: string;
}

export const repeats = (r: Repeat) => !!r.days?.length;

export function occursOn(r: Repeat, date: string): boolean {
  if (!repeats(r)) return date === r.date;
  if (daysBetween(r.date, date) < 0 || (r.until && daysBetween(date, r.until) < 0)) return false;
  return r.days!.includes(weekday(date));
}

/** Its days from `from` to `to` (both included). */
export function occurrences(r: Repeat, from: string, to: string): string[] {
  if (!repeats(r)) return daysBetween(from, r.date) >= 0 && daysBetween(r.date, to) >= 0 ? [r.date] : [];
  const out: string[] = [];
  let day = daysBetween(from, r.date) > 0 ? r.date : from;
  const end = r.until && daysBetween(r.until, to) > 0 ? r.until : to;
  for (; daysBetween(day, end) >= 0; day = addDays(day, 1)) if (r.days!.includes(weekday(day))) out.push(day);
  return out;
}

/** The next day it happens, on or after `from`. */
export function nextOccurrence(r: Repeat, from: string): string | null {
  if (!repeats(r)) return daysBetween(from, r.date) >= 0 ? r.date : null;
  return occurrences(r, from, r.until ?? addDays(from, 7))[0] ?? null;
}

const DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

/** "Every day", "Every Mon, Wed and Fri", or "" when it doesn't repeat. */
export function describeRepeat(r: Repeat, names = weekdayNames()): string {
  if (!repeats(r)) return '';
  if (r.days!.length === 7) return 'Every day';
  const list = [...r.days!].sort((a, b) => a - b).map((d) => names[d]);
  return `Every ${list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0]}`;
}

// ---- calendar events --------------------------------------------------

export interface CalendarEvent extends Repeat {
  id: string;
  title: string;
  /** HH:MM; without start and end, an all-day event. */
  start?: string;
  end?: string;
  details?: string;
}

const compact = (date: string) => date.replaceAll('-', '');
const stamp = (date: string, time: string) => `${compact(date)}T${time.replace(':', '')}00`;

/** The repeat rule calendars understand, e.g. FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261220T235959. */
export function rrule(r: Repeat): string {
  if (!repeats(r)) return '';
  const days = [...r.days!].sort((a, b) => a - b);
  const rule = days.length === 7 ? ['FREQ=DAILY'] : ['FREQ=WEEKLY', `BYDAY=${days.map((d) => DAY_CODES[d]).join(',')}`];
  if (r.until) rule.push(`UNTIL=${compact(r.until)}T235959`);
  return rule.join(';');
}

function eventTimes(ev: CalendarEvent): [string, string] {
  if (!isTime(ev.start) || !isTime(ev.end)) return [compact(ev.date), compact(addDays(ev.date, 1))];
  // Ending at or before it starts: it ends the next day.
  const endDate = minutesOf(ev.end) > minutesOf(ev.start) ? ev.date : addDays(ev.date, 1);
  return [stamp(ev.date, ev.start), stamp(endDate, ev.end)];
}

/** Opens Google Calendar with the event filled in, ready to save. `zone` is the device's time zone. */
export function googleCalendarUrl(ev: CalendarEvent, zone: string): string {
  const [start, end] = eventTimes(ev);
  const params = new URLSearchParams({ action: 'TEMPLATE', text: ev.title, dates: `${start}/${end}` });
  if (ev.details) params.set('details', ev.details);
  if (isTime(ev.start)) params.set('ctz', zone);
  const rule = rrule(ev);
  if (rule) params.set('recur', `RRULE:${rule}`);
  return `https://calendar.google.com/calendar/render?${params}`;
}

const escapeText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Lines of an .ics file are folded at 75 bytes (UTF-8), continuing with a space. */
function fold(line: string): string {
  const enc = new TextEncoder();
  const parts: string[] = [];
  let part = '';
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > (parts.length ? 74 : 75)) {
      parts.push(part);
      part = '';
      bytes = 0;
    }
    part += ch;
    bytes += n;
  }
  parts.push(part);
  return parts.join('\r\n ');
}

/** An .ics file with these events. Times are local ("floating"): they stay at the same clock time. */
export function icsFile(events: CalendarEvent[], now: Date): string {
  const dtstamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Study Log//Study calendar//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const ev of events) {
    const [start, end] = eventTimes(ev);
    const allDay = !start.includes('T');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${ev.id}@study-log`,
      `DTSTAMP:${dtstamp}`,
      allDay ? `DTSTART;VALUE=DATE:${start}` : `DTSTART:${start}`,
      allDay ? `DTEND;VALUE=DATE:${end}` : `DTEND:${end}`,
    );
    const rule = rrule(ev);
    if (rule) lines.push(`RRULE:${rule}`);
    lines.push(`SUMMARY:${escapeText(ev.title)}`);
    if (ev.details) lines.push(`DESCRIPTION:${escapeText(ev.details)}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

/** The device's time zone, e.g. Asia/Tokyo. */
export function deviceZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}
