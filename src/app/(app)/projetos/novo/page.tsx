import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth/session";
import { listFieldDefinitions } from "@/lib/actions/field-definitions";
import { ProjectForm } from "@/components/projects/project-form";

export default async function NovoProjetoPage() {
  const profile = await getCurrentProfile();
  if (!profile || (profile.role !== "admin" && profile.role !== "equipa")) {
    redirect("/projetos");
  }

  const fieldDefinitions = await listFieldDefinitions();

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-4 text-lg font-semibold text-slate-900">Novo projeto</h1>
      <ProjectForm fieldDefinitions={fieldDefinitions} />
    </div>
  );
}
