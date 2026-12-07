import { expect, test } from 'vitest';
import {
  addDays,
  dateKey,
  daysBetween,
  describeRepeat,
  examPhase,
  examStart,
  googleCalendarUrl,
  icsFile,
  isDate,
  isTime,
  localDate,
  monthGrid,
  nextOccurrence,
  occurrences,
  occursOn,
  relativeDay,
  remaining,
  rrule,
} from '../src/lib/calendar';
import { examColor, planEvent, plansOn, repeatLabel, upcoming } from '../src/lib/plans';
import type { StudyPlan } from '../src/lib/types';

test('local dates and times', () => {
  expect(dateKey(localDate('2026-12-20', '09:30'))).toBe('2026-12-20');
  expect(localDate('2026-12-20', '09:30').getHours()).toBe(9);
  expect(isDate('2026-02-28')).toBe(true);
  expect(isDate('2026-02-30')).toBe(false);
  expect(isDate('20-12-2026')).toBe(false);
  expect(isTime('09:05')).toBe(true);
  expect(isTime('24:00')).toBe(false);
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  expect(daysBetween('2026-12-07', '2026-12-20')).toBe(13);
  expect(daysBetween('2026-03-20', '2026-04-05')).toBe(16); // across clock changes
});

test('the exam countdown', () => {
  const exam = { examDate: '2026-12-20', examTime: '09:00' };
  expect(examStart(exam)).toEqual(localDate('2026-12-20', '09:00'));
  expect(examStart({ examDate: '2026-12-20' })).toEqual(localDate('2026-12-20'));
  expect(examStart({})).toBeNull();
  expect(remaining(localDate('2026-12-20', '09:00'), localDate('2026-12-07', '04:47'))).toEqual({ days: 13, hours: 4, minutes: 13, seconds: 0 });
  expect(remaining(localDate('2026-12-20'), localDate('2026-12-21'))).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
  expect(examPhase(exam, localDate('2026-12-07', '10:00'))).toBe('ahead');
  expect(examPhase(exam, localDate('2026-12-20', '08:59'))).toBe('ahead');
  expect(examPhase(exam, localDate('2026-12-20', '11:00'))).toBe('today');
  expect(examPhase(exam, localDate('2026-12-21', '08:00'))).toBe('over');
  expect(examPhase({}, new Date())).toBe('none');
  expect([0, 1, 13, -1, -3].map(relativeDay)).toEqual(['today', 'tomorrow', 'in 13 days', 'yesterday', '3 days ago']);
});

test('a month on the calendar, Sunday first', () => {
  const weeks = monthGrid(2026, 11); // December 2026 starts on a Tuesday
  expect(weeks.length).toBe(5);
  expect(weeks[0][0]).toBe('2026-11-29');
  expect(weeks[0][2]).toBe('2026-12-01');
  expect(weeks[4][6]).toBe('2027-01-02');
});

test('study time that repeats', () => {
  const r = { date: '2026-12-07', days: [1, 3], until: '2026-12-20' }; // Mondays and Wednesdays
  expect(occurrences(r, '2026-12-01', '2026-12-31')).toEqual(['2026-12-07', '2026-12-09', '2026-12-14', '2026-12-16']);
  expect(occurrences(r, '2026-12-10', '2026-12-15')).toEqual(['2026-12-14']);
  expect(occursOn(r, '2026-12-14')).toBe(true);
  expect(occursOn(r, '2026-12-15')).toBe(false);
  expect(occursOn(r, '2026-12-21')).toBe(false); // after it ends
  expect(nextOccurrence(r, '2026-12-10')).toBe('2026-12-14');
  expect(nextOccurrence(r, '2026-12-17')).toBeNull();
  const once = { date: '2026-12-08' };
  expect(occurrences(once, '2026-12-01', '2026-12-31')).toEqual(['2026-12-08']);
  expect(occursOn(once, '2026-12-08')).toBe(true);
  expect(nextOccurrence(once, '2026-12-09')).toBeNull();
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  expect(describeRepeat(r, names)).toBe('Every Mon and Wed');
  expect(describeRepeat({ date: '2026-12-07', days: [5, 1, 3] }, names)).toBe('Every Mon, Wed and Fri');
  expect(describeRepeat({ date: '2026-12-07', days: [0, 1, 2, 3, 4, 5, 6] }, names)).toBe('Every day');
  expect(describeRepeat(once, names)).toBe('');
  expect(rrule(r)).toBe('FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261220T235959');
  expect(rrule({ date: '2026-12-07', days: [0, 1, 2, 3, 4, 5, 6] })).toBe('FREQ=DAILY');
});

test('Google Calendar links', () => {
  const url = new URL(
    googleCalendarUrl({ id: 'p1', title: 'Study: Practice exam 3', date: '2026-12-08', start: '19:00', end: '20:30', days: [1, 3], until: '2026-12-20', details: 'Flagged questions' }, 'Asia/Tokyo'),
  );
  expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render');
  expect(url.searchParams.get('action')).toBe('TEMPLATE');
  expect(url.searchParams.get('text')).toBe('Study: Practice exam 3');
  expect(url.searchParams.get('dates')).toBe('20261208T190000/20261208T203000');
  expect(url.searchParams.get('ctz')).toBe('Asia/Tokyo');
  expect(url.searchParams.get('recur')).toBe('RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261220T235959');
  expect(url.searchParams.get('details')).toBe('Flagged questions');
  // The exam without a time: an all-day event
  const day = new URL(googleCalendarUrl({ id: 'e1', title: 'Exam', date: '2026-12-20' }, 'Asia/Tokyo'));
  expect(day.searchParams.get('dates')).toBe('20261220/20261221');
  expect(day.searchParams.has('ctz')).toBe(false);
  // Past midnight: ends the next day
  expect(new URL(googleCalendarUrl({ id: 'p2', title: 'Late', date: '2026-12-08', start: '23:30', end: '00:30' }, 'UTC')).searchParams.get('dates')).toBe('20261208T233000/20261209T003000');
});

test('.ics files for Apple Calendar, Outlook and Google', () => {
  const ics = icsFile(
    [
      { id: 'p1', title: 'Study: Business Units, Data Spaces; roles', date: '2026-12-08', start: '19:00', end: '20:00', days: [1, 3], until: '2026-12-20', details: 'Line one\nLine two, with a comma' },
      { id: 'e1', title: 'Exam: Salesforce Certified Marketing Cloud Next Consultant — 試験日', date: '2026-12-20' },
    ],
    new Date('2026-12-07T03:04:05.678Z'),
  );
  const lines = ics.split('\r\n');
  expect(lines[0]).toBe('BEGIN:VCALENDAR');
  expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  expect(lines).toContain('DTSTART:20261208T190000');
  expect(lines).toContain('DTEND:20261208T200000');
  expect(lines).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261220T235959');
  expect(lines).toContain('DTSTAMP:20261207T030405Z');
  expect(lines).toContain('SUMMARY:Study: Business Units\\, Data Spaces\\; roles');
  expect(lines).toContain('DESCRIPTION:Line one\\nLine two\\, with a comma');
  expect(lines).toContain('DTSTART;VALUE=DATE:20261220');
  expect(lines).toContain('DTEND;VALUE=DATE:20261221');
  // Long lines are folded at 75 bytes without splitting a character
  for (const l of lines) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  expect(ics.replace(/\r\n /g, '')).toContain('SUMMARY:Exam: Salesforce Certified Marketing Cloud Next Consultant — 試験日');
});


test('planned study time: on a day, coming up, and as a calendar event', () => {
  const T = '2026-12-07T00:00:00.000Z';
  const plan = (id: string, extra: Partial<StudyPlan>): StudyPlan => ({ id, createdAt: T, updatedAt: T, examId: 'e1', title: '', date: '2026-12-07', start: '19:00', end: '20:00', ...extra });
  const weekly = plan('w', { title: 'Practice exam 3', date: '2026-12-08', days: [1, 3], until: '2026-12-20', start: '19:00', end: '20:30', note: 'Flagged ones first' }); // planned on a Tuesday, for Mon and Wed
  const morning = plan('m', { date: '2026-12-09', start: '07:00', end: '07:30' });
  const plans = [weekly, morning];
  expect(plansOn(plans, '2026-12-09').map((p) => p.id)).toEqual(['m', 'w']);
  expect(plansOn(plans, '2026-12-08').map((p) => p.id)).toEqual([]); // a Tuesday: not one of its days
  expect(upcoming(plans, '2026-12-08', 4).map((x) => `${x.date} ${x.plan.id}`)).toEqual(['2026-12-09 m', '2026-12-09 w', '2026-12-14 w', '2026-12-16 w']);
  expect(repeatLabel(weekly, (d) => `[${d}]`)).toMatch(/^Every .+ and .+ until \[2026-12-20\]$/);
  expect(repeatLabel(morning, (d) => d)).toBe('');
  const ev = planEvent(weekly, 'MC Next', 'https://x/#/exam/e1');
  expect(ev.date).toBe('2026-12-09'); // its first real day, a Wednesday
  expect(ev.title).toBe('Study: Practice exam 3');
  expect(ev.details).toBe('MC Next\n\nFlagged ones first\n\nStudy Log: https://x/#/exam/e1');
  expect(planEvent(morning, 'MC Next', 'l').title).toBe('Study: MC Next');
  const exams = [{ id: 'e1', createdAt: T, updatedAt: T, name: 'A', order: 0 }, { id: 'e2', createdAt: T, updatedAt: T, name: 'B', order: 1 }];
  expect(examColor(exams, 'e2')).not.toBe(examColor(exams, 'e1'));
});
