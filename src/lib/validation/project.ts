import { z } from "zod";
import { PROJECT_TYPES, CONFIGURABLE_FIELDS, ROLES } from "@/lib/types/domain";

export const blockSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (esperado AAAA-MM-DD)"),
  period: z.enum(["manha", "tarde"]),
});

export const visibleFieldsSchema = z
  .record(z.enum(CONFIGURABLE_FIELDS), z.array(z.enum(ROLES)))
  .optional();

const baseProjectSchema = z.object({
  title: z.string().trim().min(1, "O título é obrigatório."),
  client: z.string().trim().optional().nullable(),
  type: z.enum(PROJECT_TYPES),
  budget: z.coerce.number().nonnegative().optional().nullable(),
  private_notes: z.string().optional().nullable(),
  location: z.string().trim().optional().nullable(),
  blocks_needed: z.coerce.number().int().min(1).max(60),
  visible_fields: visibleFieldsSchema,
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
