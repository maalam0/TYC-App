import clsx from "clsx";
import { getWeekDays, toISODate } from "@/lib/calendar-grid";
import { ProjectChip } from "./project-chip";
import type { CalendarBooking } from "@/lib/actions/calendar";

const WEEKDAYS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];

export function WeekView({ anchor, bookings }: { anchor: Date; bookings: CalendarBooking[] }) {
  const days = getWeekDays(anchor);
  const today = toISODate(new Date());

  const byDate = new Map<string, CalendarBooking[]>();
  for (const b of bookings) {
    const arr = byDate.get(b.date) ?? [];
    arr.push(b);
    byDate.set(b.date, arr);
  }

  return (
    <div className="min-w-[720px]">
      <div className="grid grid-cols-7 divide-x divide-slate-200 border border-slate-200">
        {days.map((day, i) => {
          const iso = toISODate(day);
          return (
            <div
              key={iso}
              className={clsx(
                "border-b border-slate-200 px-2 py-2 text-center text-xs font-medium",
                iso === today ? "bg-slate-900 text-white" : "text-slate-600"
              )}
            >
              {WEEKDAYS[i]}
              <div className="text-sm font-semibold">{day.getDate()}</div>
            </div>
          );
        })}
      </div>
      {(["manha", "tarde"] as const).map((period) => (
        <div key={period} className="grid grid-cols-7 divide-x divide-slate-200 border-x border-b border-slate-200">
          {days.map((day) => {
            const iso = toISODate(day);
            const items = (byDate.get(iso) ?? []).filter((b) => b.period === period);
            return (
              <div key={iso} className="flex min-h-[110px] flex-col gap-1 p-2">
                <span className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  {period === "manha" ? "Manhã" : "Tarde"}
                </span>
                {items.map((b) => (
                  <ProjectChip key={b.id} booking={b} />
                ))}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
