import clsx from "clsx";
import type { Priority, ProjectStatus, BookingStatus } from "@/lib/types/domain";

const PRIORITY_STYLES: Record<Priority, string> = {
  maxima: "bg-rose-100 text-rose-700 border-rose-200",
  media: "bg-sky-100 text-sky-700 border-sky-200",
};

const PRIORITY_LABELS: Record<Priority, string> = {
  maxima: "Máxima",
  media: "Média",
};

export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium",
        PRIORITY_STYLES[priority]
      )}
    >
      {PRIORITY_LABELS[priority]}
    </span>
  );
}

const STATUS_STYLES: Record<ProjectStatus, string> = {
  por_marcar: "bg-slate-100 text-slate-600 border-slate-200",
  agendado: "bg-emerald-100 text-emerald-700 border-emerald-200",
  em_conflito: "bg-amber-100 text-amber-800 border-amber-200",
  concluido: "bg-violet-100 text-violet-700 border-violet-200",
};

const STATUS_LABELS: Record<ProjectStatus, string> = {
  por_marcar: "Por marcar",
  agendado: "Agendado",
  em_conflito: "Em conflito",
  concluido: "Concluído",
};

export function StatusBadge({ status }: { status: ProjectStatus }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium",
        STATUS_STYLES[status]
      )}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  confirmado: "Confirmado",
  realocado: "Realocado automaticamente",
  em_conflito: "Em conflito",
  cancelado: "Cancelado",
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  const styles: Record<BookingStatus, string> = {
    confirmado: "bg-emerald-100 text-emerald-700 border-emerald-200",
    realocado: "bg-amber-100 text-amber-800 border-amber-200",
    em_conflito: "bg-rose-100 text-rose-700 border-rose-200",
    cancelado: "bg-slate-100 text-slate-500 border-slate-200",
  };
  return (
    <span className={clsx("inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium", styles[status])}>
      {BOOKING_STATUS_LABELS[status]}
    </span>
  );
}
