"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateProjectDetails } from "@/lib/actions/projects";
import {
  CONFIGURABLE_FIELDS,
  DEFAULT_FIELD_VISIBILITY,
  type ConfigurableField,
  type Role,
  type VisibleFieldsMap,
} from "@/lib/types/domain";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Card } from "@/components/ui/card";

const FIELD_LABELS: Record<ConfigurableField, string> = {
  client: "Cliente",
  budget: "Orçamento",
  private_notes: "Notas privadas",
  location: "Localização",
  attachments: "Anexos",
  window: "Janela de tempo",
  fixed_blocks: "Datas/blocos",
};

const TOGGLE_ROLES: Role[] = ["equipa", "externo"];

export function ProjectEditForm({
  projectId,
  isAdmin,
  initial,
}: {
  projectId: string;
  isAdmin: boolean;
  initial: {
    title: string;
    client: string | null;
    budget: number | null;
    private_notes: string | null;
    location: string | null;
    visible_fields: VisibleFieldsMap;
  };
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(initial.title);
  const [client, setClient] = useState(initial.client ?? "");
  const [budget, setBudget] = useState(initial.budget?.toString() ?? "");
  const [location, setLocation] = useState(initial.location ?? "");
  const [notes, setNotes] = useState(initial.private_notes ?? "");
  const [visibleFields, setVisibleFields] = useState<VisibleFieldsMap>(initial.visible_fields ?? {});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!open) {
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Editar
      </Button>
    );
  }

  function toggleRole(field: ConfigurableField, role: Role) {
    setVisibleFields((prev) => {
      const current = prev[field] ?? DEFAULT_FIELD_VISIBILITY[field];
      const has = current.includes(role);
      const next = has ? current.filter((r) => r !== role) : [...current, role];
      return { ...prev, [field]: next };
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const result = await updateProjectDetails({
      id: projectId,
      title,
      client: client || null,
      budget: budget ? Number(budget) : null,
      private_notes: notes || null,
      location: location || null,
      visible_fields: isAdmin ? visibleFields : undefined,
    });

    setSubmitting(false);
    if (!result.ok) {
      setError(result.error ?? "Erro ao guardar.");
      return;
    }
    setOpen(false);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Card className="space-y-4 p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Título">
            <Input required value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Cliente">
            <Input value={client} onChange={(e) => setClient(e.target.value)} />
          </Field>
          <Field label="Orçamento (€)">
            <Input type="number" min="0" step="0.01" value={budget} onChange={(e) => setBudget(e.target.value)} />
          </Field>
          <Field label="Localização">
            <Input value={location} onChange={(e) => setLocation(e.target.value)} />
          </Field>
        </div>
        <Field label="Notas privadas">
          <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </Card>

      {isAdmin && (
        <Card className="space-y-3 p-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Visibilidade de campos</h2>
            <p className="text-xs text-slate-500">
              Escolhe que roles veem cada campo neste projeto. O admin vê sempre tudo.
            </p>
          </div>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-xs text-slate-500">
                <th className="py-1 font-medium">Campo</th>
                {TOGGLE_ROLES.map((role) => (
                  <th key={role} className="py-1 text-center font-medium">
                    {role === "equipa" ? "Equipa" : "Externo"}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {CONFIGURABLE_FIELDS.map((field) => {
                const current = visibleFields[field] ?? DEFAULT_FIELD_VISIBILITY[field];
                return (
                  <tr key={field} className="border-t border-slate-100">
                    <td className="py-1.5">{FIELD_LABELS[field]}</td>
                    {TOGGLE_ROLES.map((role) => (
                      <td key={role} className="py-1.5 text-center">
                        <input
                          type="checkbox"
                          checked={current.includes(role)}
                          onChange={() => toggleRole(field, role)}
                        />
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      {error && <p className="text-sm text-rose-600">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={submitting}>
          {submitting ? "A guardar..." : "Guardar"}
        </Button>
        <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
