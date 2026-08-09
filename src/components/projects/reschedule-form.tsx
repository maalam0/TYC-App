"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { rescheduleProject } from "@/lib/actions/projects";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import type { Priority } from "@/lib/types/domain";

interface BlockRow {
  date: string;
  period: "manha" | "tarde";
}

export function RescheduleForm({
  projectId,
  priority,
  currentWindowStart,
  currentWindowEnd,
  currentBlocksNeeded,
}: {
  projectId: string;
  priority: Priority;
  currentWindowStart: string | null;
  currentWindowEnd: string | null;
  currentBlocksNeeded: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [windowStart, setWindowStart] = useState(currentWindowStart ?? "");
  const [windowEnd, setWindowEnd] = useState(currentWindowEnd ?? "");
  const [blocksNeeded, setBlocksNeeded] = useState(currentBlocksNeeded);
  const [blocks, setBlocks] = useState<BlockRow[]>([{ date: "", period: "manha" }]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!open) {
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Reagendar
      </Button>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const payload =
      priority === "media"
        ? { window_start: windowStart, window_end: windowEnd, blocks_needed: blocksNeeded }
        : { blocks: blocks.filter((b) => b.date) };

    const result = await rescheduleProject(projectId, payload);
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error ?? "Erro ao reagendar.");
      return;
    }
    setOpen(false);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3">
      {priority === "media" ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Início da janela">
            <Input type="date" required value={windowStart} onChange={(e) => setWindowStart(e.target.value)} />
          </Field>
          <Field label="Fim da janela">
            <Input type="date" required value={windowEnd} onChange={(e) => setWindowEnd(e.target.value)} />
          </Field>
          <Field label="Nº de blocos">
            <Input
              type="number"
              min={1}
              required
              value={blocksNeeded}
              onChange={(e) => setBlocksNeeded(Number(e.target.value))}
            />
          </Field>
        </div>
      ) : (
        <div className="space-y-2">
          {blocks.map((b, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input
                type="date"
                required
                value={b.date}
                onChange={(e) => setBlocks((prev) => prev.map((row, idx) => (idx === i ? { ...row, date: e.target.value } : row)))}
              />
              <Select
                value={b.period}
                onChange={(e) =>
                  setBlocks((prev) =>
                    prev.map((row, idx) => (idx === i ? { ...row, period: e.target.value as "manha" | "tarde" } : row))
                  )
                }
              >
                <option value="manha">Manhã</option>
                <option value="tarde">Tarde</option>
              </Select>
              {blocks.length > 1 && (
                <Button type="button" variant="ghost" onClick={() => setBlocks((prev) => prev.filter((_, idx) => idx !== i))}>
                  <Trash2 size={14} />
                </Button>
              )}
            </div>
          ))}
          <Button type="button" variant="secondary" onClick={() => setBlocks((b) => [...b, { date: "", period: "manha" }])}>
            <Plus size={14} /> Bloco
          </Button>
        </div>
      )}
      {error && <p className="text-sm text-rose-600">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={submitting}>
          {submitting ? "A reagendar..." : "Confirmar"}
        </Button>
        <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
