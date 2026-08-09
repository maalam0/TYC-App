import Link from "next/link";
import clsx from "clsx";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { monthLabel, shiftAnchor, toISODate, weekRangeLabel, getWeekDays } from "@/lib/calendar-grid";

export function CalendarToolbar({ anchor, view }: { anchor: Date; view: "mes" | "semana" }) {
  const prev = shiftAnchor(anchor, view, -1);
  const next = shiftAnchor(anchor, view, 1);
  const label = view === "mes" ? monthLabel(anchor) : weekRangeLabel(getWeekDays(anchor));

  function href(a: Date, v: "mes" | "semana") {
    return `/calendario?vista=${v}&data=${toISODate(a)}`;
  }

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <Link
          href={href(prev, view)}
          className="rounded-md border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100"
        >
          <ChevronLeft size={16} />
        </Link>
        <Link
          href={href(new Date(), view)}
          className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100"
        >
          Hoje
        </Link>
        <Link
          href={href(next, view)}
          className="rounded-md border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100"
        >
          <ChevronRight size={16} />
        </Link>
        <h1 className="ml-2 text-base font-semibold capitalize text-slate-900">{label}</h1>
      </div>
      <div className="flex overflow-hidden rounded-md border border-slate-300 text-sm">
        <Link
          href={href(anchor, "semana")}
          className={clsx("px-3 py-1.5", view === "semana" ? "bg-slate-900 text-white" : "bg-white text-slate-600 hover:bg-slate-100")}
        >
          Semana
        </Link>
        <Link
          href={href(anchor, "mes")}
          className={clsx("px-3 py-1.5", view === "mes" ? "bg-slate-900 text-white" : "bg-white text-slate-600 hover:bg-slate-100")}
        >
          Mês
        </Link>
      </div>
    </div>
  );
}
