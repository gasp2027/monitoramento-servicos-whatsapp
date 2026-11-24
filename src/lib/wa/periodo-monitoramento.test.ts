import { describe, test } from "node:test";
import assert from "node:assert/strict";
const expect = (v: unknown) => ({ toEqual: (e: unknown) => assert.deepEqual(v, e), toBe: (e: unknown) => assert.equal(v, e) });
import { periodoPadraoMonitoramento } from "./periodo-monitoramento.ts";

describe("Período padrão exclusivo do Monitoramento", () => {
  test("acumula desde 03/08/2026 até o último dia carregado", () => {
    expect(periodoPadraoMonitoramento("2026-10-18")).toEqual({
      atalho: "inicio",
      dataInicio: "2026-08-03",
      dataFim: "2026-10-18",
    });
  });

  test("acompanha novos registros sem usar a data do calendário", () => {
    expect(periodoPadraoMonitoramento("2026-10-19").dataFim).toBe("2026-10-19");
    expect(periodoPadraoMonitoramento("2026-10-18").dataFim).toBe("2026-10-18");
  });

  test("mantém 03/08/2026 enquanto não há registros carregados", () => {
    expect(periodoPadraoMonitoramento(null)).toEqual({
      atalho: "inicio",
      dataInicio: "2026-08-03",
      dataFim: "2026-08-03",
    });
  });
});