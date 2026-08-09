import { listOpenConflicts } from "@/lib/actions/conflicts";
import { getCurrentProfile } from "@/lib/auth/session";
import { Card } from "@/components/ui/card";
import { ConflictCard } from "@/components/conflicts/conflict-card";

export default async function ConflitosPage() {
  const [conflicts, profile] = await Promise.all([listOpenConflicts(), getCurrentProfile()]);
  const isAdmin = profile?.role === "admin";

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-1 text-lg font-semibold text-slate-900">Conflitos</h1>
      <p className="mb-4 text-sm text-slate-500">
        Realocações automáticas que não encontraram blocos livres suficientes — precisam de decisão manual.
      </p>

      {conflicts.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-500">Sem conflitos em aberto.</Card>
      ) : (
        <div className="space-y-3">
          {conflicts.map((c) => (
            <ConflictCard key={c.id} conflict={c} isAdmin={isAdmin} />
          ))}
        </div>
      )}
    </div>
  );
}
