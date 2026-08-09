"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { dismissConflict, extendWindowAndRetry, retryConflict, type ConflictWithProject } from "@/lib/actions/conflicts";
import { PROJECT_TYPE_LABELS } from "@/lib/types/domain";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import Link from "next/link";

export function ConflictCard({ conflict, isAdmin }: { conflict: ConflictWithProject; isAdmin: boolean }) {
  const router = useRouter();
  const [newEnd, setNewEnd] = useState(conflict.project.window_end ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<{ ok: boolean; error?: string }>) {
    startTransition(async () => {
      setError(null);
      const result = await action();
      if (!result.ok) setError(result.error ?? "Não foi possível resolver.");
      else router.refresh();
    });
  }

  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-start gap-2">
        <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-600" />
        <div className="min-w-0 flex-1">
          <Link href={`/projetos/${conflict.project.id}`} className="font-medium text-slate-900 hover:underline">
            {conflict.project.title}
          </Link>
          <p className="text-xs text-slate-500">{PROJECT_TYPE_LABELS[conflict.project.type]}</p>
          <p className="mt-1 text-sm text-slate-700">{conflict.reason}</p>
        </div>
      </div>

      {isAdmin && (
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <Button type="button" variant="secondary" disabled={pending} onClick={() => run(() => retryConflict(conflict.id))}>
            Tentar novamente
          </Button>
          {conflict.project.window_end && (
            <>
              <Input
                type="date"
                value={newEnd}
                onChange={(e) => setNewEnd(e.target.value)}
                className="w-auto"
              />
              <Button
                type="button"
                variant="secondary"
                disabled={pending || !newEnd}
                onClick={() => run(() => extendWindowAndRetry(conflict.id, newEnd))}
              >
                Alargar janela e tentar
              </Button>
            </>
          )}
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={() => run(() => dismissConflict(conflict.id, "Resolvido manualmente pelo admin."))}
          >
            Marcar como resolvido
          </Button>
        </div>
      )}

      {error && <p className="text-sm text-rose-600">{error}</p>}
    </Card>
  );
}
