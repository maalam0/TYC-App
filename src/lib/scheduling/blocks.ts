import { addDays, formatISO, parseISO, isBefore, isEqual } from "date-fns";
import type { Period } from "@/lib/types/domain";
import { PERIODS } from "@/lib/types/domain";

export interface Block {
  date: string; // YYYY-MM-DD
  period: Period;
}

export function blockKey(block: Block): string {
  return `${block.date}_${block.period}`;
}

export function sameBlock(a: Block, b: Block): boolean {
  return a.date === b.date && a.period === b.period;
}

/**
 * Enumera todos os blocos de meio-dia (manhã/tarde) entre duas datas,
 * inclusive. Por decisão (ver README secção "Por decidir"), fins de semana
 * contam como disponíveis por defeito — não há calendário de feriados.
 */
export function enumerateBlocks(startISO: string, endISO: string): Block[] {
  const start = parseISO(startISO);
  const end = parseISO(endISO);
  const blocks: Block[] = [];
  let cursor = start;
  while (isBefore(cursor, end) || isEqual(cursor, end)) {
    const date = formatISO(cursor, { representation: "date" });
    for (const period of PERIODS) {
      blocks.push({ date, period });
    }
    cursor = addDays(cursor, 1);
  }
  return blocks;
}

export function sortBlocks(blocks: Block[]): Block[] {
  return [...blocks].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return a.period === b.period ? 0 : a.period === "manha" ? -1 : 1;
  });
}
