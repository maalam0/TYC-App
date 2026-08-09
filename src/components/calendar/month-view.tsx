import clsx from "clsx";
import { getMonthMatrix, toISODate } from "@/lib/calendar-grid";
import { ProjectChip } from "./project-chip";
import type { CalendarBooking } from "@/lib/actions/calendar";

const WEEKDAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

export function MonthView({ anchor, bookings }: { anchor: Date; bookings: CalendarBooking[] }) {
  const weeks = getMonthMatrix(anchor);
  const month = anchor.getMonth();
  const today = toISODate(new Date());

  const byDate = new Map<string, CalendarBooking[]>();
  for (const b of bookings) {
    const arr = byDate.get(b.date) ?? [];
    arr.push(b);
    byDate.set(b.date, arr);
  }

  return (
    <div className="min-w-[720px]">
      <div className="grid grid-cols-7 border-b border-slate-200 text-xs font-medium text-slate-500">
        {WEEKDAYS.map((d) => (
          <div key={d} className="px-2 py-2">
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 auto-rows-[96px] divide-x divide-y divide-slate-200 border-l border-slate-200">
        {weeks.flat().map((day) => {
          const iso = toISODate(day);
          const dayBookings = byDate.get(iso) ?? [];
          const manha = dayBookings.filter((b) => b.period === "manha");
          const tarde = dayBookings.filter((b) => b.period === "tarde");
          return (
            <div
              key={iso}
              className={clsx(
                "flex flex-col gap-1 border-b border-r border-slate-200 p-1.5",
                day.getMonth() !== month && "bg-slate-50 text-slate-400"
              )}
            >
              <span
                className={clsx(
                  "self-end text-xs font-medium",
                  iso === today && "flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-white"
                )}
              >
                {day.getDate()}
              </span>
              <div className="flex flex-col gap-0.5">
                {manha.map((b) => (
                  <ProjectChip key={b.id} booking={b} />
                ))}
              </div>
              <div className="mt-auto flex flex-col gap-0.5">
                {tarde.map((b) => (
                  <ProjectChip key={b.id} booking={b} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
