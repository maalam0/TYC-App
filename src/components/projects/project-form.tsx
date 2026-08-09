"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { createProject } from "@/lib/actions/projects";
import { PROJECT_TYPE_LABELS, PROJECT_TYPES, type FieldDefinition, type ProjectType } from "@/lib/types/domain";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Card } from "@/components/ui/card";

const FIXED_TYPES: ProjectType[] = ["publicidade", "cinema_fase2"];

interface BlockRow {
  date: string;
  period: "manha" | "tarde";
}

function DynamicFieldInput({
  def,
  value,
  onChange,
}: {
  def: FieldDefinition;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  switch (def.field_type) {
    case "textarea":
      return <Textarea rows={3} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />;
    case "number":
      return (
        <Input
          type="number"
          step="0.01"
          value={value === undefined ? "" : String(value)}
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
          {def.options.map((opt) => (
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

export function ProjectForm({ fieldDefinitions }: { fieldDefinitions: FieldDefinition[] }) {
  const router = useRouter();
  const [type, setType] = useState<ProjectType>("publicidade");
  const [title, setTitle] = useState("");
  const [customValues, setCustomValues] = useState<Record<string, unknown>>({});
  const [windowStart, setWindowStart] = useState("");
  const [windowEnd, setWindowEnd] = useState("");
  const [blocksNeeded, setBlocksNeeded] = useState(10);
  const [strategy, setStrategy] = useState<"earliest" | "balanced">("earliest");
  const [blocks, setBlocks] = useState<BlockRow[]>([{ date: "", period: "manha" }]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isFixed = FIXED_TYPES.includes(type);

  const applicableFields = useMemo(
    () =>
      [...fieldDefinitions]
        .filter((def) => def.applicable_types.length === 0 || def.applicable_types.includes(type))
        .sort((a, b) => a.sort_order - b.sort_order),
    [fieldDefinitions, type]
  );

  function updateBlock(index: number, patch: Partial<BlockRow>) {
    setBlocks((prev) => prev.map((b, i) => (i === index ? { ...b, ...patch } : b)));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const common = { title, type, custom_fields: customValues };

    const payload = isFixed
      ? { ...common, blocks: blocks.filter((b) => b.date) }
      : { ...common, window_start: windowStart, window_end: windowEnd, blocks_needed: blocksNeeded, strategy };

    const result = await createProject(payload);
    setSubmitting(false);

    if (!result.ok) {
      setError(result.error ?? "Erro ao criar o projeto.");
      return;
    }

    router.push(`/projetos/${result.data!.id}`);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <Card className="space-y-4 p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Título">
            <Input required value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Tipo de trabalho">
            <Select value={type} onChange={(e) => setType(e.target.value as ProjectType)}>
              {PROJECT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {PROJECT_TYPE_LABELS[t]}
                </option>
              ))}
            </Select>
          </Field>
          {applicableFields.map((def) => (
            <Field key={def.key} label={def.label}>
              <DynamicFieldInput
                def={def}
                value={customValues[def.key]}
                onChange={(v) => setCustomValues((prev) => ({ ...prev, [def.key]: v }))}
              />
            </Field>
          ))}
        </div>
      </Card>

      {isFixed ? (
        <Card className="space-y-3 p-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Blocos fixos</h2>
              <p className="text-xs text-slate-500">
                Prioridade máxima — datas escolhidas manualmente, nunca movidas automaticamente.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setBlocks((b) => [...b, { date: "", period: "manha" }])}
            >
              <Plus size={14} /> Bloco
            </Button>
          </div>
          <div className="space-y-2">
            {blocks.map((b, i) => (
              <div key={i} className="flex items-center gap-2">
                <Input
                  type="date"
                  required
                  value={b.date}
                  onChange={(e) => updateBlock(i, { date: e.target.value })}
                />
                <Select value={b.period} onChange={(e) => updateBlock(i, { period: e.target.value as "manha" | "tarde" })}>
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
          </div>
        </Card>
      ) : (
        <Card className="space-y-4 p-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Janela e blocos necessários</h2>
            <p className="text-xs text-slate-500">
              Prioridade média — o sistema escolhe automaticamente os blocos livres dentro da janela.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Início da janela">
              <Input type="date" required value={windowStart} onChange={(e) => setWindowStart(e.target.value)} />
            </Field>
            <Field label="Fim da janela">
              <Input type="date" required value={windowEnd} onChange={(e) => setWindowEnd(e.target.value)} />
            </Field>
            <Field label="Nº de blocos (meios-dias)">
              <Input
                type="number"
                min={1}
                required
                value={blocksNeeded}
                onChange={(e) => setBlocksNeeded(Number(e.target.value))}
              />
            </Field>
          </div>
          <Field label="Estratégia de alocação">
            <Select value={strategy} onChange={(e) => setStrategy(e.target.value as "earliest" | "balanced")}>
              <option value="earliest">O mais cedo possível</option>
              <option value="balanced">Distribuído pela janela</option>
            </Select>
          </Field>
        </Card>
      )}

      {error && <p className="text-sm text-rose-600">{error}</p>}

      <div className="flex gap-2">
        <Button type="submit" disabled={submitting}>
          {submitting ? "A criar..." : "Criar projeto"}
        </Button>
        <Button type="button" variant="secondary" onClick={() => router.back()}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
