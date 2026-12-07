// Planned study time: what's on a day, what's coming up, and the calendar event for it.
import { addDays, describeRepeat, nextOccurrence, occurrences, occursOn, type CalendarEvent } from './calendar';
import type { Exam, StudyPlan } from './types';

/** Colours that tell exams apart on the calendar (readable on light and dark pages). */
export const EXAM_COLORS = ['#4a78b5', '#c07a3e', '#3f8f6b', '#9a5fb0', '#c0566b', '#3c8fa3'];

export function examColor(exams: Exam[], examId: string): string {
  const i = exams.findIndex((e) => e.id === examId);
  return EXAM_COLORS[(i < 0 ? 0 : i) % EXAM_COLORS.length];
}

/** What it says in a calendar: "Study: Practice exam 3", or the exam's name. */
export function planTitle(p: StudyPlan, examName: string): string {
  return `Study: ${p.title.trim() || examName}`;
}

/** Planned study on a day, earliest first. */
export function plansOn(plans: StudyPlan[], date: string): StudyPlan[] {
  return plans.filter((p) => occursOn(p, date)).sort((a, b) => a.start.localeCompare(b.start));
}

export interface PlanDay {
  plan: StudyPlan;
  date: string;
}

/** The next `count` planned study times from `from` (within `days` days), in order. */
export function upcoming(plans: StudyPlan[], from: string, count: number, days = 60): PlanDay[] {
  const to = addDays(from, days);
  return plans
    .flatMap((plan) => occurrences(plan, from, to).map((date) => ({ plan, date })))
    .sort((a, b) => a.date.localeCompare(b.date) || a.plan.start.localeCompare(b.plan.start))
    .slice(0, count);
}

/** "Every Mon and Wed until Sun, Dec 20", for a repeating study time. */
export function repeatLabel(p: StudyPlan, formatDay: (date: string) => string): string {
  const every = describeRepeat(p);
  return every && p.until ? `${every} until ${formatDay(p.until)}` : every;
}

/**
 * The study time as a calendar event. It starts on its first real day: a calendar would
 * otherwise also put it on the day it was planned from, when that isn't one of its weekdays.
 */
export function planEvent(p: StudyPlan, examName: string, link: string): CalendarEvent {
  const lines = [examName, p.note?.trim() ?? '', `Study Log: ${link}`].filter(Boolean);
  return {
    id: p.id,
    title: planTitle(p, examName),
    date: nextOccurrence(p, p.date) ?? p.date,
    start: p.start,
    end: p.end,
    days: p.days,
    until: p.until,
    details: lines.join('\n\n'),
  };
}
