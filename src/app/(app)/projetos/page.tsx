import Link from "next/link";
import { Plus } from "lucide-react";
import { listProjects } from "@/lib/actions/projects";
import { getCurrentProfile } from "@/lib/auth/session";
import { PROJECT_TYPE_LABELS } from "@/lib/types/domain";
import { PriorityBadge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default async function ProjetosPage() {
  const [projects, profile] = await Promise.all([listProjects(), getCurrentProfile()]);
  const canEdit = profile?.role === "admin" || profile?.role === "equipa";

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-lg font-semibold text-slate-900">Projetos</h1>
        {canEdit && (
          <Link href="/projetos/novo">
            <Button>
              <Plus size={16} /> Novo projeto
            </Button>
          </Link>
        )}
      </div>

      {projects.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-500">Ainda não há projetos.</Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => {
            const client = p.customFields.find((f) => f.key === "client")?.value;
            return (
              <Link key={p.id} href={`/projetos/${p.id}`}>
                <Card className="flex h-full flex-col gap-2 p-4 hover:border-slate-400">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-medium text-slate-900">{p.title}</h2>
                    <StatusBadge status={p.status} />
                  </div>
                  {typeof client === "string" && client && <p className="text-sm text-slate-500">{client}</p>}
                  <div className="mt-auto flex items-center justify-between pt-2">
                    <span className="text-xs text-slate-500">{PROJECT_TYPE_LABELS[p.type]}</span>
                    <PriorityBadge priority={p.priority} />
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
