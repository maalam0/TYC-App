import { z } from "zod";
import { PROJECT_TYPES, ROLES, type CustomFieldValue, type FieldDefinition } from "@/lib/types/domain";

export const blockSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (esperado AAAA-MM-DD)"),
  period: z.enum(["manha", "tarde"]),
});

// As chaves são "window" | "fixed_blocks" | "attachments" (campos de
// sistema) ou a `key` de um campo configurável — dinâmico, por isso não dá
// para usar z.enum aqui.
export const visibleFieldsSchema = z.record(z.string(), z.array(z.enum(ROLES))).optional();

const baseProjectSchema = z.object({
  title: z.string().trim().min(1, "O título é obrigatório."),
  type: z.enum(PROJECT_TYPES),
  blocks_needed: z.coerce.number().int().min(1).max(60),
  visible_fields: visibleFieldsSchema,
  // Valores em bruto dos campos configuráveis (ver field-definitions.ts);
  // validados e convertidos conforme o tipo de cada campo em
  // `coerceCustomFieldValues`, não aqui — os tipos são dinâmicos.
  custom_fields: z.record(z.string(), z.unknown()).optional(),
});

// Trabalhos de prioridade MÉDIA (cinema fase 1, séries): janela de tempo,
// o motor escolhe os blocos.
export const createFlexibleProjectSchema = baseProjectSchema.extend({
  type: z.enum(["cinema_fase1", "series"]),
  window_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  window_end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  strategy: z.enum(["earliest", "balanced"]).default("earliest"),
});

// Trabalhos de prioridade MÁXIMA (publicidade, cinema fase 2): datas fixas
// escolhidas manualmente por quem marca. `blocks_needed` é derivado do
// nº de blocos escolhidos, não pedido ao utilizador.
export const createFixedProjectSchema = baseProjectSchema.omit({ blocks_needed: true }).extend({
  type: z.enum(["publicidade", "cinema_fase2"]),
  blocks: z.array(blockSchema).min(1, "Escolhe pelo menos um bloco."),
});

export const createProjectSchema = z.discriminatedUnion("type", [
  createFlexibleProjectSchema.extend({ type: z.literal("cinema_fase1") }),
  createFlexibleProjectSchema.extend({ type: z.literal("series") }),
  createFixedProjectSchema.extend({ type: z.literal("publicidade") }),
  createFixedProjectSchema.extend({ type: z.literal("cinema_fase2") }),
]);

export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export const updateProjectDetailsSchema = baseProjectSchema
  .omit({ type: true, blocks_needed: true })
  .partial()
  .extend({ id: z.string().uuid() });

export type UpdateProjectDetailsInput = z.infer<typeof updateProjectDetailsSchema>;

/**
 * Converte os valores em bruto de `custom_fields` para os tipos corretos,
 * usando as definições de campo atuais (geríveis pelo admin). Chaves que
 * não correspondem a nenhuma definição são ignoradas — nunca gravamos
 * dados arbitrários no JSON. Devolve um erro legível na primeira falha.
 */
export function coerceCustomFieldValues(
  fieldDefinitions: FieldDefinition[],
  raw: Record<string, unknown> | undefined
): { values: Record<string, CustomFieldValue>; error?: string } {
  const values: Record<string, CustomFieldValue> = {};
  if (!raw) return { values };

  for (const def of fieldDefinitions) {
    const rawValue = raw[def.key];
    if (rawValue === undefined || rawValue === null || rawValue === "") continue;

    switch (def.field_type) {
      case "text":
      case "textarea": {
        values[def.key] = String(rawValue).trim();
        break;
      }
      case "number": {
        const n = Number(rawValue);
        if (Number.isNaN(n)) return { values, error: `"${def.label}" tem de ser um número.` };
        values[def.key] = n;
        break;
      }
      case "date": {
        if (typeof rawValue !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(rawValue)) {
          return { values, error: `"${def.label}" tem de ser uma data válida.` };
        }
        values[def.key] = rawValue;
        break;
      }
      case "boolean": {
        values[def.key] = rawValue === true || rawValue === "true" || rawValue === "1";
        break;
      }
      case "select": {
        if (!def.options.includes(String(rawValue))) {
          return { values, error: `"${def.label}" tem de ser uma das opções definidas.` };
        }
        values[def.key] = String(rawValue);
        break;
      }
    }
  }

  return { values };
}
