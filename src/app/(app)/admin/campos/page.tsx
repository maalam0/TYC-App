import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth/session";
import { listFieldDefinitions } from "@/lib/actions/field-definitions";
import { FieldDefinitionsManager } from "@/components/admin/field-definitions-manager";

export default async function CamposPage() {
  const profile = await getCurrentProfile();
  if (!profile || profile.role !== "admin") redirect("/calendario");

  const fieldDefinitions = await listFieldDefinitions();

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">Campos dos trabalhos</h1>
        <p className="text-sm text-slate-500">
          Define que campos aparecem na ficha de cada tipo de trabalho e quem os vê por defeito. A visibilidade
          pode sempre ser ajustada por projeto individual na respetiva ficha.
        </p>
      </div>
      <FieldDefinitionsManager fieldDefinitions={fieldDefinitions} />
    </div>
  );
}
