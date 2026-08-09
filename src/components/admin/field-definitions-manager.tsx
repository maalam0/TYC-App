"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import {
  createFieldDefinition,
  deleteFieldDefinition,
  moveFieldDefinition,
  updateFieldDefinition,
} from "@/lib/actions/field-definitions";
import {
  FIELD_TYPES,
  FIELD_TYPE_LABELS,
  PROJECT_TYPE_LABELS,
  PROJECT_TYPES,
  type FieldDefinition,
  type FieldType,
  type ProjectType,
  type Role,
} from "@/lib/types/domain";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { Card } from "@/components/ui/card";

const EDITABLE_ROLES: Role[] = ["equipa", "externo"];

interface FormState {
  label: string;
  field_type: FieldType;
  options: string;
  applicable_types: ProjectType[];
  default_visible_roles: Role[];
}

const EMPTY_FORM: FormState = {
  label: "",
  field_type: "text",
  options: "",
  applicable_types: [],
  default_visible_roles: ["admin"],
};

function toPayload(form: FormState) {
  return {
    label: form.label,
    field_type: form.field_type,
    options: form.options
      .split(",")
      .map((o) => o.trim())
      .filter(Boolean),
    applicable_types: form.applicable_types,
    default_visible_roles: form.default_visible_roles,
  };
}

function FieldFormFields({ form, setForm }: { form: FormState; setForm: (f: FormState) => void }) {
  function toggleType(type: ProjectType) {
    setForm({
      ...form,
      applicable_types: form.applicable_types.includes(type)
        ? form.applicable_types.filter((t) => t !== type)
        : [...form.applicable_types, type],
    });
  }

  function toggleRole(role: Role) {
    setForm({
      ...form,
      default_visible_roles: form.default_visible_roles.includes(role)
        ? form.default_visible_roles.filter((r) => r !== role)
        : [...form.default_visible_roles, role],
    });
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Nome do campo">
        <Input required value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
      </Field>
      <Field label="Tipo">
        <Select value={form.field_type} onChange={(e) => setForm({ ...form, field_type: e.target.value as FieldType })}>
          {FIELD_TYPES.map((t) => (
            <option key={t} value={t}>
              {FIELD_TYPE_LABELS[t]}
            </option>
          ))}
        </Select>
      </Field>
      {form.field_type === "select" && (
        <Field label="Opções (separadas por vírgula)" hint="Ex.: DCP, ProRes, H264">
          <Input value={form.options} onChange={(e) => setForm({ ...form, options: e.target.value })} />
        </Field>
      )}
      <div className="sm:col-span-2">
        <span className="mb-1 block text-sm font-medium text-slate-700">Aplica-se a</span>
        <div className="flex flex-wrap gap-3 text-sm">
          {PROJECT_TYPES.map((t) => (
            <label key={t} className="flex items-center gap-1.5">
              <input type="checkbox" checked={form.applicable_types.includes(t)} onChange={() => toggleType(t)} />
              {PROJECT_TYPE_LABELS[t]}
            </label>
          ))}
        </div>
        <p className="mt-1 text-xs text-slate-500">Nenhuma opção marcada = aparece em todos os tipos.</p>
      </div>
      <div className="sm:col-span-2">
        <span className="mb-1 block text-sm font-medium text-slate-700">Visível por defeito a</span>
        <div className="flex flex-wrap gap-3 text-sm">
          <span className="text-slate-400">Admin (sempre)</span>
          {EDITABLE_ROLES.map((r) => (
            <label key={r} className="flex items-center gap-1.5">
              <input type="checkbox" checked={form.default_visible_roles.includes(r)} onChange={() => toggleRole(r)} />
              {r === "equipa" ? "Equipa" : "Externo"}
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}

function FieldRow({ def, isFirst, isLast }: { def: FieldDefinition; isFirst: boolean; isLast: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<FormState>({
    label: def.label,
    field_type: def.field_type,
    options: def.options.join(", "),
    applicable_types: def.applicable_types,
    default_visible_roles: def.default_visible_roles,
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const result = await updateFieldDefinition({ id: def.id, ...toPayload(form) });
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error ?? "Erro ao guardar.");
      return;
    }
    setEditing(false);
    router.refresh();
  }

  async function handleDelete() {
    if (!confirm(`Apagar o campo "${def.label}"? Os valores já preenchidos deixam de aparecer.`)) return;
    await deleteFieldDefinition(def.id);
    router.refresh();
  }

  if (editing) {
    return (
      <Card className="space-y-3 p-4">
        <form onSubmit={handleSave} className="space-y-3">
          <FieldFormFields form={form} setForm={setForm} />
          {error && <p className="text-sm text-rose-600">{error}</p>}
          <div className="flex gap-2">
            <Button type="submit" disabled={submitting}>
              {submitting ? "A guardar..." : "Guardar"}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setEditing(false)}>
              Cancelar
            </Button>
          </div>
        </form>
      </Card>
    );
  }

  return (
    <Card className="flex items-center justify-between gap-3 p-3">
      <div className="min-w-0">
        <p className="font-medium text-slate-900">{def.label}</p>
        <p className="text-xs text-slate-500">
          {FIELD_TYPE_LABELS[def.field_type]} ·{" "}
          {def.applicable_types.length === 0
            ? "todos os tipos"
            : def.applicable_types.map((t) => PROJECT_TYPE_LABELS[t]).join(", ")}{" "}
          · visível a admin{def.default_visible_roles.includes("equipa") ? ", equipa" : ""}
          {def.default_visible_roles.includes("externo") ? ", externo" : ""} por defeito
        </p>
      </div>
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          disabled={isFirst}
          onClick={() => moveFieldDefinition(def.id, "up").then(() => router.refresh())}
        >
          <ArrowUp size={14} />
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={isLast}
          onClick={() => moveFieldDefinition(def.id, "down").then(() => router.refresh())}
        >
          <ArrowDown size={14} />
        </Button>
        <Button type="button" variant="secondary" onClick={() => setEditing(true)}>
          Editar
        </Button>
        <Button type="button" variant="ghost" onClick={handleDelete}>
          <Trash2 size={14} />
        </Button>
      </div>
    </Card>
  );
}

export function FieldDefinitionsManager({ fieldDefinitions }: { fieldDefinitions: FieldDefinition[] }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const result = await createFieldDefinition(toPayload(form));
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error ?? "Erro ao criar campo.");
      return;
    }
    setForm(EMPTY_FORM);
    setCreating(false);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {fieldDefinitions.map((def, i) => (
          <FieldRow key={def.id} def={def} isFirst={i === 0} isLast={i === fieldDefinitions.length - 1} />
        ))}
        {fieldDefinitions.length === 0 && (
          <Card className="p-6 text-center text-sm text-slate-500">Ainda não há campos configurados.</Card>
        )}
      </div>

      {creating ? (
        <Card className="p-4">
          <form onSubmit={handleCreate} className="space-y-3">
            <FieldFormFields form={form} setForm={setForm} />
            {error && <p className="text-sm text-rose-600">{error}</p>}
            <div className="flex gap-2">
              <Button type="submit" disabled={submitting}>
                {submitting ? "A criar..." : "Criar campo"}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setCreating(false)}>
                Cancelar
              </Button>
            </div>
          </form>
        </Card>
      ) : (
        <Button type="button" variant="secondary" onClick={() => setCreating(true)}>
          <Plus size={14} /> Novo campo
        </Button>
      )}
    </div>
  );
}

