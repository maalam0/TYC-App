import { endOfMonth, endOfWeek, startOfMonth, startOfWeek } from "date-fns";
import { listBookingsInRange } from "@/lib/actions/calendar";
import { parseAnchor, toISODate } from "@/lib/calendar-grid";
import { CalendarToolbar } from "@/components/calendar/calendar-toolbar";
import { MonthView } from "@/components/calendar/month-view";
import { WeekView } from "@/components/calendar/week-view";
import { Card } from "@/components/ui/card";

export default async function CalendarioPage({
  searchParams,
}: {
  searchParams: Promise<{ vista?: string; data?: string }>;
}) {
  const params = await searchParams;
  const view: "mes" | "semana" = params.vista === "semana" ? "semana" : "mes";
  const anchor = parseAnchor(params.data);

  const rangeStart = view === "mes" ? startOfMonth(anchor) : startOfWeek(anchor, { weekStartsOn: 1 });
  const rangeEnd = view === "mes" ? endOfMonth(anchor) : endOfWeek(anchor, { weekStartsOn: 1 });
  const bufferedStart = startOfWeek(rangeStart, { weekStartsOn: 1 });
  const bufferedEnd = endOfWeek(rangeEnd, { weekStartsOn: 1 });

  const bookings = await listBookingsInRange(toISODate(bufferedStart), toISODate(bufferedEnd));

  return (
    <div>
      <CalendarToolbar anchor={anchor} view={view} />
      <Card className="overflow-x-auto p-2">
        {view === "mes" ? (
          <MonthView anchor={anchor} bookings={bookings} />
        ) : (
          <WeekView anchor={anchor} bookings={bookings} />
        )}
      </Card>
      <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded border border-rose-300 bg-rose-100" /> Prioridade máxima (fixo)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded border border-sky-300 bg-sky-100" /> Prioridade média (flexível)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded border border-amber-400 bg-amber-100" /> Em conflito
        </span>
      </div>
    </div>
  );
}
