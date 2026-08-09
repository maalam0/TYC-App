import Link from "next/link";
import clsx from "clsx";
import { AlertTriangle } from "lucide-react";
import type { CalendarBooking } from "@/lib/actions/calendar";

const PRIORITY_CHIP: Record<CalendarBooking["project"]["priority"], string> = {
  maxima: "bg-rose-100 text-rose-800 border-rose-300",
  media: "bg-sky-100 text-sky-800 border-sky-300",
};

export function ProjectChip({ booking }: { booking: CalendarBooking }) {
  const inConflict = booking.status === "em_conflito";
  return (
    <Link
      href={`/projetos/${booking.project.id}`}
      className={clsx(
        "flex items-center gap-1 truncate rounded border px-1.5 py-0.5 text-xs font-medium hover:opacity-80",
        inConflict ? "border-amber-400 bg-amber-100 text-amber-900" : PRIORITY_CHIP[booking.project.priority]
      )}
      title={`${booking.project.title}${booking.project.client ? " — " + booking.project.client : ""}`}
    >
      {inConflict && <AlertTriangle size={11} className="shrink-0" />}
      <span className="truncate">{booking.project.title}</span>
    </Link>
  );
}
