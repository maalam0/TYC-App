import { notFound } from "next/navigation";
import { getProjectDetail } from "@/lib/actions/projects";
import { getCurrentProfile } from "@/lib/auth/session";
import { listUsers } from "@/lib/actions/users";
import { listAttachments } from "@/lib/actions/attachments";
import { PROJECT_TYPE_LABELS } from "@/lib/types/domain";
import { PriorityBadge, StatusBadge, BookingStatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ProjectEditForm } from "@/components/projects/project-edit-form";
import { RescheduleForm } from "@/components/projects/reschedule-form";
import { AttachmentsPanel } from "@/components/projects/attachments-panel";
import { CollaboratorsEditor } from "@/components/projects/collaborators-editor";
import { DeleteProjectButton } from "@/components/projects/delete-project-button";

export default async function ProjetoDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [detail, profile] = await Promise.all([getProjectDetail(id), getCurrentProfile()]);
  if (!detail || !profile) notFound();

  const { project, bookings, attachmentsVisible, collaboratorIds } = detail;
  const canEdit = profile.role === "admin" || profile.role === "equipa";
  const isAdmin = profile.role === "admin";

  const [attachments, allUsers] = await Promise.all([
    attachmentsVisible ? listAttachments(id) : Promise.resolve([]),
    canEdit ? listUsers() : Promise.resolve([]),
  ]);

  const PERIOD_LABEL = { manha: "Manhã", tarde: "Tarde" } as const;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">{project.title}</h1>
          <p className="text-sm text-slate-500">{PROJECT_TYPE_LABELS[project.type]}</p>
        </div>
        <div className="flex items-center gap-2">
          <PriorityBadge priority={project.priority} />
          <StatusBadge status={project.status} />
        </div>
      </div>

      <Card className="space-y-2 p-4 text-sm">
        {project.client !== null && (
          <p>
            <span className="font-medium text-slate-700">Cliente:</span> {project.client}
          </p>
        )}
        {project.location !== null && (
          <p>
            <span className="font-medium text-slate-700">Localização:</span> {project.location}
          </p>
        )}
        {project.budget !== null && (
          <p>
            <span className="font-medium text-slate-700">Orçamento:</span> {project.budget.toLocaleString("pt-PT", { style: "currency", currency: "EUR" })}
          </p>
        )}
        {project.window_start && project.window_end && (
          <p>
            <span className="font-medium text-slate-700">Janela:</span> {project.window_start} a {project.window_end}
          </p>
        )}
        {project.private_notes !== null && project.private_notes !== "" && (
          <p>
            <span className="font-medium text-slate-700">Notas privadas:</span> {project.private_notes}
          </p>
        )}
        <p>
          <span className="font-medium text-slate-700">Blocos necessários:</span> {project.blocks_needed}
        </p>
      </Card>

      {canEdit && (
        <ProjectEditForm
          projectId={project.id}
          isAdmin={isAdmin}
          initial={{
            title: project.title,
            client: project.client,
            budget: project.budget,
            private_notes: project.private_notes,
            location: project.location,
            visible_fields: project.visible_fields,
          }}
        />
      )}

      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Blocos agendados</h2>
          {canEdit && (
            <RescheduleForm
              projectId={project.id}
              priority={project.priority}
              currentWindowStart={project.window_start}
              currentWindowEnd={project.window_end}
              currentBlocksNeeded={project.blocks_needed}
            />
          )}
        </div>
        {bookings.length === 0 ? (
          <p className="text-sm text-slate-500">Ainda sem blocos agendados.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-xs text-slate-500">
                <th className="py-1 font-medium">Data</th>
                <th className="py-1 font-medium">Período</th>
                <th className="py-1 font-medium">Tipo</th>
                <th className="py-1 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((b) => (
                <tr key={b.id} className="border-t border-slate-100">
                  <td className="py-1.5">{b.date}</td>
                  <td className="py-1.5">{PERIOD_LABEL[b.period]}</td>
                  <td className="py-1.5">{b.kind === "fixo" ? "Fixo" : "Flexível"}</td>
                  <td className="py-1.5">
                    <BookingStatusBadge status={b.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {attachmentsVisible && (
        <Card className="p-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Anexos</h2>
          <AttachmentsPanel projectId={project.id} initial={attachments} canEdit={canEdit} />
        </Card>
      )}

      {canEdit && (
        <Card className="p-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Colaboradores externos</h2>
          <p className="mb-2 text-xs text-slate-500">
            Só os utilizadores marcados aqui, com role &quot;Colaborador externo&quot;, veem este projeto.
          </p>
          <CollaboratorsEditor
            projectId={project.id}
            users={allUsers.filter((u) => u.role === "externo")}
            selectedIds={collaboratorIds}
          />
        </Card>
      )}

      {canEdit && (
        <div className="flex justify-end">
          <DeleteProjectButton projectId={project.id} />
        </div>
      )}
    </div>
  );
}
