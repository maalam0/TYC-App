"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateProjectDetails } from "@/lib/actions/projects";
import {
  DEFAULT_SYSTEM_FIELD_VISIBILITY,
  SYSTEM_FIELDS,
  SYSTEM_FIELD_LABELS,
  type Role,
  type SystemField,
  type VisibleFieldsMap,
} from "@/lib/types/domain";
import type { VisibleCustomField } from "@/lib/visibility/fields";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Card } from "@/components/ui/card";

const TOGGLE_ROLES: Role[] = ["equipa", "externo"];

function DynamicFieldInput({
  field,
  value,
  onChange,
}: {
  field: VisibleCustomField;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  switch (field.field_type) {
    case "textarea":
      return <Textarea rows={3} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />;
    case "number":
      return (
        <Input
          type="number"
          step="0.01"
          value={value === null || value === undefined ? "" : String(value)}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "date":
      return <Input type="date" value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />;
    case "boolean":
      return (
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
          Sim
        </label>
      );
    case "select":
      return (
        <Select value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)}>
          <option value="">—</option>
          {field.options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </Select>
      );
    case "text":
    default:
      return <Input value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />;
  }
}

export function ProjectEditForm({
  projectId,
  isAdmin,
  title: initialTitle,
  customFields,
  visibleFields: initialVisibleFields,
}: {
  projectId: string;
  isAdmin: boolean;
  title: string;
  customFields: VisibleCustomField[];
  visibleFields: VisibleFieldsMap;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(initialTitle);
  const [values, setValues] = useState<Record<string, unknown>>(
    Object.fromEntries(customFields.map((f) => [f.key, f.value]))
  );
  const [visibleFields, setVisibleFields] = useState<VisibleFieldsMap>(initialVisibleFields ?? {});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!open) {
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Editar
      </Button>
    );
  }

  function toggleRole(key: string, defaultRoles: Role[], role: Role) {
    setVisibleFields((prev) => {
      const current = prev[key] ?? defaultRoles;
      const has = current.includes(role);
      const next = has ? current.filter((r) => r !== role) : [...current, role];
      return { ...prev, [key]: next };
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const result = await updateProjectDetails({
      id: projectId,
      title,
      custom_fields: values,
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
        <Field label="Título">
          <Input required value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          {customFields.map((field) => (
            <Field key={field.key} label={field.label}>
              <DynamicFieldInput
                field={field}
                value={values[field.key]}
                onChange={(v) => setValues((prev) => ({ ...prev, [field.key]: v }))}
              />
            </Field>
          ))}
        </div>
        {customFields.length === 0 && (
          <p className="text-sm text-slate-500">
            Não há campos configuráveis aplicáveis a este tipo de projeto.{" "}
            {isAdmin && "Podes criar campos novos em Campos."}
          </p>
        )}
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
              {SYSTEM_FIELDS.map((key: SystemField) => {
                const defaults = DEFAULT_SYSTEM_FIELD_VISIBILITY[key];
                const current = visibleFields[key] ?? defaults;
                return (
                  <tr key={key} className="border-t border-slate-100">
                    <td className="py-1.5">{SYSTEM_FIELD_LABELS[key]}</td>
                    {TOGGLE_ROLES.map((role) => (
                      <td key={role} className="py-1.5 text-center">
                        <input
                          type="checkbox"
                          checked={current.includes(role)}
                          onChange={() => toggleRole(key, defaults, role)}
                        />
                      </td>
                    ))}
                  </tr>
                );
              })}
              {customFields.map((field) => {
                const current = visibleFields[field.key] ?? field.default_visible_roles;
                return (
                  <tr key={field.key} className="border-t border-slate-100">
                    <td className="py-1.5">{field.label}</td>
                    {TOGGLE_ROLES.map((role) => (
                      <td key={role} className="py-1.5 text-center">
                        <input
                          type="checkbox"
                          checked={current.includes(role)}
                          onChange={() => toggleRole(field.key, field.default_visible_roles, role)}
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
