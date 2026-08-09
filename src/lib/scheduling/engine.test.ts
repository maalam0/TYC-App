import { describe, expect, it } from "vitest";
import { allocateFreeBlocks, resolveFixedPlacement, type ExistingBooking, type ProjectWindow } from "./engine";
import { blockKey } from "./blocks";

describe("allocateFreeBlocks", () => {
  it("preenche os blocos mais cedo possível por defeito", () => {
    const result = allocateFreeBlocks("2026-01-01", "2026-01-05", 2, new Set());
    expect(result.success).toBe(true);
    expect(result.blocks).toEqual([
      { date: "2026-01-01", period: "manha" },
      { date: "2026-01-01", period: "tarde" },
    ]);
  });

  it("salta blocos já ocupados", () => {
    const occupied = new Set([blockKey({ date: "2026-01-01", period: "manha" })]);
    const result = allocateFreeBlocks("2026-01-01", "2026-01-05", 2, occupied);
    expect(result.success).toBe(true);
    expect(result.blocks).toEqual([
      { date: "2026-01-01", period: "tarde" },
      { date: "2026-01-02", period: "manha" },
    ]);
  });

  it("reporta shortfall quando não há blocos livres suficientes na janela", () => {
    const result = allocateFreeBlocks("2026-01-01", "2026-01-01", 5, new Set());
    expect(result.success).toBe(false);
    expect(result.blocks).toHaveLength(2);
    expect(result.shortfall).toBe(3);
  });

  it("distribui de forma equilibrada com a estratégia balanced", () => {
    const result = allocateFreeBlocks("2026-01-01", "2026-01-10", 4, new Set(), "balanced");
    expect(result.success).toBe(true);
    expect(result.blocks).toHaveLength(4);
    // deve cobrir mais do que os 2 primeiros dias
    const lastDate = result.blocks[result.blocks.length - 1].date;
    expect(lastDate > "2026-01-02").toBe(true);
  });
});

describe("resolveFixedPlacement", () => {
  const seriesWindow: ProjectWindow = {
    windowStart: "2026-02-01",
    windowEnd: "2026-02-07",
    blocksNeeded: 2,
  };

  it("liberta e realoca blocos médios em conflito com um novo trabalho fixo", () => {
    const existing: ExistingBooking[] = [
      {
        id: "b1",
        projectId: "series-1",
        date: "2026-02-03",
        period: "manha",
        kind: "flexivel",
        status: "confirmado",
      },
      {
        id: "b2",
        projectId: "series-1",
        date: "2026-02-03",
        period: "tarde",
        kind: "flexivel",
        status: "confirmado",
      },
    ];

    const result = resolveFixedPlacement(
      { projectId: "pub-1", blocks: [{ date: "2026-02-03", period: "manha" }] },
      existing,
      { "series-1": seriesWindow }
    );

    expect(result.hardConflicts).toHaveLength(0);
    expect(result.reallocations).toHaveLength(1);
    const outcome = result.reallocations[0];
    expect(outcome.projectId).toBe("series-1");
    expect(outcome.moved).toHaveLength(1);
    expect(outcome.moved[0].bookingId).toBe("b1");
    // preenche o bloco livre mais cedo dentro da janela (estratégia "earliest"),
    // que não pode ser 2026-02-03 (agora ocupado pelo novo fixo + por b2)
    expect(outcome.moved[0].to).toEqual({ date: "2026-02-01", period: "manha" });
    expect(outcome.unresolved).toHaveLength(0);
  });

  it("assinala conflito quando não há blocos livres suficientes na janela do projeto médio", () => {
    const tightWindow: ProjectWindow = {
      windowStart: "2026-03-01",
      windowEnd: "2026-03-01",
      blocksNeeded: 1,
    };
    const existing: ExistingBooking[] = [
      {
        id: "b1",
        projectId: "series-2",
        date: "2026-03-01",
        period: "manha",
        kind: "flexivel",
        status: "confirmado",
      },
      // ocupa o único outro bloco da janela (tarde), de outro projeto,
      // para que não sobre nenhum bloco livre quando b1 for deslocado.
      {
        id: "b-other",
        projectId: "other-project",
        date: "2026-03-01",
        period: "tarde",
        kind: "flexivel",
        status: "confirmado",
      },
    ];

    const result = resolveFixedPlacement(
      { projectId: "pub-2", blocks: [{ date: "2026-03-01", period: "manha" }] },
      existing,
      { "series-2": tightWindow }
    );

    expect(result.hardConflicts).toHaveLength(0);
    const outcome = result.reallocations[0];
    expect(outcome.moved).toHaveLength(0);
    expect(outcome.unresolved).toHaveLength(1);
    expect(outcome.unresolved[0].bookingId).toBe("b1");
    expect(outcome.shortfall).toBe(1);
  });

  it("reporta conflito rígido quando dois trabalhos fixos colidem, sem tentar realocar", () => {
    const existing: ExistingBooking[] = [
      {
        id: "b1",
        projectId: "pub-existing",
        date: "2026-04-10",
        period: "manha",
        kind: "fixo",
        status: "confirmado",
      },
    ];

    const result = resolveFixedPlacement(
      { projectId: "pub-new", blocks: [{ date: "2026-04-10", period: "manha" }] },
      existing,
      {}
    );

    expect(result.hardConflicts).toHaveLength(1);
    expect(result.hardConflicts[0].blockedBy.id).toBe("b1");
    expect(result.reallocations).toHaveLength(0);
  });

  it("não reconta reservas canceladas ou já em conflito como colisão", () => {
    const existing: ExistingBooking[] = [
      {
        id: "b1",
        projectId: "series-3",
        date: "2026-05-01",
        period: "manha",
        kind: "flexivel",
        status: "cancelado",
      },
    ];

    const result = resolveFixedPlacement(
      { projectId: "pub-3", blocks: [{ date: "2026-05-01", period: "manha" }] },
      existing,
      {}
    );

    expect(result.hardConflicts).toHaveLength(0);
    expect(result.reallocations).toHaveLength(0);
  });
});
