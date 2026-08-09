import {
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  endOfWeek,
  formatISO,
  startOfMonth,
  startOfWeek,
  parseISO,
} from "date-fns";

export function getMonthMatrix(anchor: Date): Date[][] {
  const monthStart = startOfMonth(anchor);
  const monthEnd = endOfMonth(anchor);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });

  const weeks: Date[][] = [];
  let cursor = gridStart;
  while (cursor <= gridEnd) {
    const week: Date[] = [];
    for (let i = 0; i < 7; i++) {
      week.push(cursor);
      cursor = addDays(cursor, 1);
    }
    weeks.push(week);
  }
  return weeks;
}

export function getWeekDays(anchor: Date): Date[] {
  const start = startOfWeek(anchor, { weekStartsOn: 1 });
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function toISODate(date: Date): string {
  return formatISO(date, { representation: "date" });
}

export function parseAnchor(dateParam?: string): Date {
  if (!dateParam) return new Date();
  try {
    return parseISO(dateParam);
  } catch {
    return new Date();
  }
}

export function shiftAnchor(anchor: Date, view: "mes" | "semana", direction: 1 | -1): Date {
  return view === "mes" ? addMonths(anchor, direction) : addWeeks(anchor, direction);
}

export function monthLabel(date: Date): string {
  return date.toLocaleDateString("pt-PT", { month: "long", year: "numeric" });
}

export function weekRangeLabel(days: Date[]): string {
  const first = days[0];
  const last = days[days.length - 1];
  return `${first.toLocaleDateString("pt-PT", { day: "2-digit", month: "short" })} – ${last.toLocaleDateString("pt-PT", { day: "2-digit", month: "short", year: "numeric" })}`;
}

export function weekdayLabel(date: Date): string {
  return date.toLocaleDateString("pt-PT", { weekday: "short" });
}
