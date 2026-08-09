// Motor de calendarização — secção 3 e 3.4 da especificação.
//
// Funções puras (sem I/O): recebem o estado atual das reservas e devolvem
// o que deveria mudar. A camada em `lib/actions` é responsável por ler o
// estado da base de dados, chamar estas funções, e persistir o resultado
// (e sincronizar com o Google Calendar).
//
// Pressuposto assumido (ver README, "Por decidir"): o estúdio é um recurso
// único — só um trabalho pode ocupar um bloco de meio-dia de cada vez
// (capacidade = 1). Isto está isolado na constante BLOCK_CAPACITY para ser
// fácil de rever no futuro.

import type { Block } from "./blocks";
import { blockKey, enumerateBlocks, sortBlocks } from "./blocks";
import type { BookingKind, BookingStatus } from "@/lib/types/domain";

export const BLOCK_CAPACITY = 1;

export type AllocationStrategy = "earliest" | "balanced";

export interface AllocationResult {
  success: boolean;
  blocks: Block[];
  shortfall: number;
}

/**
 * Escolhe `blocksNeeded` blocos livres dentro de [windowStart, windowEnd].
 *
 * - "earliest": preenche o mais cedo possível (estratégia por defeito).
 * - "balanced": distribui os blocos de forma equilibrada pela janela.
 */
export function allocateFreeBlocks(
  windowStart: string,
  windowEnd: string,
  blocksNeeded: number,
  occupied: ReadonlySet<string>,
  strategy: AllocationStrategy = "earliest"
): AllocationResult {
  if (blocksNeeded <= 0) {
    return { success: true, blocks: [], shortfall: 0 };
  }

  const all = enumerateBlocks(windowStart, windowEnd);
  const free = all.filter((b) => !occupied.has(blockKey(b)));

  if (free.length <= blocksNeeded) {
    return {
      success: free.length === blocksNeeded,
      blocks: free,
      shortfall: Math.max(0, blocksNeeded - free.length),
    };
  }

  if (strategy === "earliest") {
    return { success: true, blocks: free.slice(0, blocksNeeded), shortfall: 0 };
  }

  // balanced: escolhe índices espaçados uniformemente ao longo dos blocos livres.
  const step = free.length / blocksNeeded;
  const chosenIdx: number[] = [];
  const seen = new Set<number>();
  for (let i = 0; i < blocksNeeded; i++) {
    let idx = Math.floor(i * step);
    while (seen.has(idx) && idx < free.length - 1) idx++;
    seen.add(idx);
    chosenIdx.push(idx);
  }
  chosenIdx.sort((a, b) => a - b);
  return { success: true, blocks: chosenIdx.map((i) => free[i]), shortfall: 0 };
}

export interface ExistingBooking {
  id: string;
  projectId: string;
  date: string;
  period: Block["period"];
  kind: BookingKind;
  status: BookingStatus;
}

export interface ProjectWindow {
  windowStart: string;
  windowEnd: string;
  blocksNeeded: number;
  strategy?: AllocationStrategy;
}

/**
 * Constrói o conjunto de blocos ocupados (block key -> true) a partir das
 * reservas existentes, excluindo os estados que já libertaram o bloco.
 */
export function occupiedBlockSet(
  bookings: ExistingBooking[],
  opts: { excludeBookingIds?: Set<string> } = {}
): Set<string> {
  const set = new Set<string>();
  for (const b of bookings) {
    if (opts.excludeBookingIds?.has(b.id)) continue;
    if (b.status === "cancelado" || b.status === "em_conflito") continue;
    set.add(blockKey({ date: b.date, period: b.period }));
  }
  return set;
}

export interface FixedPlacementRequest {
  projectId: string;
  blocks: Block[];
}

export interface FixedPlacementConflict {
  /** Reserva máxima que já ocupava um dos blocos pedidos — não pode ser resolvido automaticamente. */
  blockedBy: ExistingBooking;
  block: Block;
}

export interface ReallocatedProjectOutcome {
  projectId: string;
  /** Reservas médias que perderam o bloco e foram reatribuídas a um novo. */
  moved: { bookingId: string; from: Block; to: Block }[];
  /** Reservas médias que perderam o bloco e não foi possível realocar — ficam em conflito. */
  unresolved: { bookingId: string; from: Block }[];
  shortfall: number;
}

export interface FixedPlacementResult {
  /** Se houver qualquer entrada aqui, a colocação não pode prosseguir sem decisão manual (dois trabalhos MÁXIMA a colidir). */
  hardConflicts: FixedPlacementConflict[];
  reallocations: ReallocatedProjectOutcome[];
}

/**
 * Aplica a regra da secção 3.4: quando um trabalho de prioridade MÁXIMA
 * reclama blocos, qualquer reserva de prioridade MÉDIA (flexível) que lá
 * esteja é libertada e realocada dentro da janela do respetivo projeto.
 * Reservas MÁXIMA (fixas) já existentes nesses blocos NÃO são movidas —
 * são reportadas como conflito rígido, para decisão manual de quem marca.
 *
 * `allBookings` deve conter todas as reservas ativas do sistema, exceto as
 * do próprio projeto que está a ser colocado.
 * `projectWindows` mapeia projectId -> janela/nº de blocos, necessário para
 * recalcular a realocação de cada projeto médio afetado.
 */
export function resolveFixedPlacement(
  request: FixedPlacementRequest,
  allBookings: ExistingBooking[],
  projectWindows: Record<string, ProjectWindow>
): FixedPlacementResult {
  const requestedKeys = new Set(request.blocks.map(blockKey));

  const colliding = allBookings.filter(
    (b) =>
      b.status !== "cancelado" &&
      b.status !== "em_conflito" &&
      requestedKeys.has(blockKey({ date: b.date, period: b.period }))
  );

  const hardConflicts: FixedPlacementConflict[] = [];
  const collidingFlexible: ExistingBooking[] = [];

  for (const booking of colliding) {
    const block = { date: booking.date, period: booking.period };
    if (booking.kind === "fixo") {
      hardConflicts.push({ blockedBy: booking, block });
    } else {
      collidingFlexible.push(booking);
    }
  }

  if (hardConflicts.length > 0) {
    // Não avançamos com realocações se houver colisão fixa-fixa: quem marca
    // tem de escolher outra data manualmente primeiro.
    return { hardConflicts, reallocations: [] };
  }

  const byProject = new Map<string, ExistingBooking[]>();
  for (const b of collidingFlexible) {
    const arr = byProject.get(b.projectId) ?? [];
    arr.push(b);
    byProject.set(b.projectId, arr);
  }

  const reallocations: ReallocatedProjectOutcome[] = [];

  for (const [projectId, lostBookings] of byProject) {
    const window = projectWindows[projectId];
    if (!window) {
      // Sem janela conhecida (não devia acontecer): marca tudo como não resolvido.
      reallocations.push({
        projectId,
        moved: [],
        unresolved: lostBookings.map((b) => ({
          bookingId: b.id,
          from: { date: b.date, period: b.period },
        })),
        shortfall: lostBookings.length,
      });
      continue;
    }

    const lostIds = new Set(lostBookings.map((b) => b.id));
    // Ocupado = todas as reservas ativas do sistema, exceto as que este
    // projeto está prestes a perder (essas ficam livres para serem
    // reatribuídas, possivelmente a si próprias), e incluindo os novos
    // blocos fixos que acabaram de ser reclamados.
    const occupied = occupiedBlockSet(allBookings, { excludeBookingIds: lostIds });
    for (const k of requestedKeys) occupied.add(k);

    const result = allocateFreeBlocks(
      window.windowStart,
      window.windowEnd,
      lostBookings.length,
      occupied,
      window.strategy ?? "earliest"
    );

    const moved: ReallocatedProjectOutcome["moved"] = [];
    const unresolved: ReallocatedProjectOutcome["unresolved"] = [];

    const sortedLost = [...lostBookings].sort((a, b) =>
      a.date === b.date ? a.period.localeCompare(b.period) : a.date < b.date ? -1 : 1
    );
    const newBlocks = sortBlocks(result.blocks);

    for (let i = 0; i < sortedLost.length; i++) {
      const from = { date: sortedLost[i].date, period: sortedLost[i].period };
      if (i < newBlocks.length) {
        moved.push({ bookingId: sortedLost[i].id, from, to: newBlocks[i] });
      } else {
        unresolved.push({ bookingId: sortedLost[i].id, from });
      }
    }

    reallocations.push({
      projectId,
      moved,
      unresolved,
      shortfall: result.shortfall,
    });
  }

  return { hardConflicts, reallocations };
}
