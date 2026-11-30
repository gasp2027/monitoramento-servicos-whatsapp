import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  agruparPorOrgao,
  agruparPorDia,
  agruparPorServico,
  atendimentosPorServicoDia,
  naFaixa,
  periodoAnterior,
  resumir,
  somarAtendimentos,
  taxaAvaliacao,
} from "./agrupamento.ts";
import type { ServicoLinha } from "./agrupamento.ts";
import type { Avaliacao } from "./avaliacoes.ts";

const vazio = [false, false, false];
const av = (p: Partial<Avaliacao>): Avaliacao => ({
  data: "2026-11-26",
  servico: "CIN",
  notaCanal: 10,
  notaServico: 10,
  canalMelhorar: vazio,
  canalPorque: vazio,
  canalGostou: vazio,
  servicoMelhorar: vazio,
  servicoPorque: vazio,
  servicoGostou: vazio,
  canal: "WhatsApp",
  comentario: "",
  sentimento: "",
  ...p,
});
const valido = (a: Avaliacao) => a.comentario.trim() !== "";

const servicos: ServicoLinha[] = [
  { nome: "CIN", ordem: 1, inicio: "2026-08-03", ativo: true },
  { nome: "Matrícula", ordem: 2, inicio: "2026-11-09", ativo: true },
  { nome: "Saúde", ordem: 3, inicio: "2026-11-26", ativo: true },
];

describe("resumir", () => {
  test("média ponderada: cada avaliação conta uma vez", () => {
    const r = resumir([av({ notaServico: 10 }), av({ notaServico: 10 }), av({ notaServico: 4 })], valido);
    assert.equal(r.n, 3);
    assert.equal(r.notaServico, 8);
  });
  test("avaliação sem nota não entra na média, mas conta na quantidade", () => {
    const r = resumir([av({ notaCanal: null, notaServico: null }), av({ notaCanal: 8, notaServico: 6 })], valido);
    assert.equal(r.n, 2);
    assert.equal(r.notaCanal, 8);
    assert.equal(r.notaServico, 6);
  });
  test("conta comentários e sentimentos", () => {
    const r = resumir(
      [av({ comentario: "ótimo", sentimento: "positivo" }), av({ comentario: "ruim", sentimento: "negativo" }), av({})],
      valido,
    );
    assert.deepEqual([r.comentarios, r.classificados, r.positivos, r.negativos], [2, 2, 1, 1]);
  });
  test("sem avaliações: médias nulas", () => {
    assert.equal(resumir([], valido).notaCanal, null);
  });
});

describe("naFaixa", () => {
  test("limites das faixas", () => {
    assert.ok(naFaixa({ notaServico: 6 }, "criticas") && !naFaixa({ notaServico: 7 }, "criticas"));
    assert.ok(naFaixa({ notaServico: 7 }, "neutras") && naFaixa({ notaServico: 8 }, "neutras"));
    assert.ok(naFaixa({ notaServico: 9 }, "promotoras") && !naFaixa({ notaServico: 8 }, "promotoras"));
    assert.ok(!naFaixa({ notaServico: null }, "criticas") && naFaixa({ notaServico: null }, "todas"));
  });
});

describe("agruparPorDia", () => {
  const lista = [av({ data: "2026-11-26" }), av({ data: "2026-11-26", servico: "Matrícula", notaServico: 8 }), av({ data: "2026-11-25" })];
  const dias = ["2026-11-24", "2026-11-25", "2026-11-26"];
  const g = agruparPorDia(lista, servicos, dias, valido);

  test("dias do mais recente ao mais antigo", () => {
    assert.deepEqual(g.map((x) => x.data), ["2026-11-26", "2026-11-25", "2026-11-24"]);
  });
  test("dia com avaliações lista os serviços já monitorados, com '–' (resumo nulo) onde não há avaliação", () => {
    const d26 = g[0]!;
    assert.deepEqual(d26.linhas.map((l) => [l.servico, l.resumo?.n ?? null]), [["CIN", 1], ["Matrícula", 1], ["Saúde", null]]);
    // serviço ainda não iniciado no dia não aparece
    assert.deepEqual(g[1]!.linhas.map((l) => l.servico), ["CIN", "Matrícula"]);
  });
  test("dia sem avaliações traz só o total", () => {
    assert.equal(g[2]!.linhas.length, 0);
    assert.equal(g[2]!.total.n, 0);
  });
  test("total do dia soma os serviços", () => {
    assert.equal(g[0]!.total.n, 2);
    assert.equal(g[0]!.total.notaServico, 9);
  });
  test("filtrar por um serviço mostra só ele", () => {
    const so = agruparPorDia(lista.filter((a) => a.servico === "CIN"), servicos, dias, valido, "CIN");
    assert.deepEqual(so[0]!.linhas.map((l) => l.servico), ["CIN"]);
  });
});

describe("agruparPorServico", () => {
  const lista = [av({ data: "2026-11-26" }), av({ data: "2026-11-25" }), av({ data: "2026-11-25", servico: "Outro" })];
  const g = agruparPorServico(lista, servicos, valido, "2026-11-26");
  test("serviço sem avaliação no período entra com total vazio; os fora do cadastro vão ao fim", () => {
    assert.deepEqual(g.map((x) => [x.servico, x.total.n]), [["CIN", 2], ["Matrícula", 0], ["Saúde", 0], ["Outro", 1]]);
  });
  test("dias do serviço do mais recente ao mais antigo", () => {
    assert.deepEqual(g[0]!.dias.map((d) => d.data), ["2026-11-26", "2026-11-25"]);
  });
  test("serviço que ainda não tinha começado no fim do período não aparece", () => {
    const g2 = agruparPorServico([av({ data: "2026-11-10" })], servicos, valido, "2026-11-10");
    assert.deepEqual(g2.map((x) => x.servico), ["CIN", "Matrícula"]);
  });
});

describe("atendimentos e taxa de avaliação", () => {
  const registros = [
    { data: "2026-11-26", servicoId: "s1", quantidade: 1000, situacao: "ativo" },
    { data: "2026-11-26", servicoId: "s2", quantidade: 200, situacao: "ativo" },
    { data: "2026-11-25", servicoId: "s1", quantidade: 500, situacao: "ativo" },
    { data: "2026-11-25", servicoId: "s1", quantidade: 999, situacao: "cancelado" },
    { data: "2026-11-25", servicoId: "fora", quantidade: 7, situacao: "ativo" },
  ];
  const mapa = atendimentosPorServicoDia(registros, [
    { id: "s1", nome: "CIN" },
    { id: "s2", nome: "Matrícula" },
  ]);
  test("agrupa por serviço e dia, ignorando cancelados e serviços desconhecidos", () => {
    assert.equal(mapa.get("CIN")!.get("2026-11-25"), 500);
    assert.equal(mapa.get("CIN")!.get("2026-11-26"), 1000);
    assert.equal(mapa.size, 2);
  });
  test("soma por período e por serviço", () => {
    assert.equal(somarAtendimentos(mapa, "2026-11-25", "2026-11-26"), 1700);
    assert.equal(somarAtendimentos(mapa, "2026-11-26", "2026-11-26", "CIN"), 1000);
    assert.equal(somarAtendimentos(mapa, "2026-11-20", "2026-11-24"), 0);
  });
  test("taxa: avaliações sobre atendimentos; sem atendimentos não há taxa", () => {
    assert.equal(taxaAvaliacao(50, 1000), 5);
    assert.equal(taxaAvaliacao(3, 0), null);
  });
});

describe("órgãos", () => {
  const orgaos = new Map([
    ["CIN", "DGPC"],
    ["Matrícula", "SEDUC"],
  ]);
  const lista = [av({}), av({}), av({ servico: "Matrícula", notaServico: 4 }), av({ servico: "Sem cadastro" })];
  test("agrupa por órgão, do mais avaliado ao menos; sem órgão vai ao fim", () => {
    const g = agruparPorOrgao(lista, orgaos, valido);
    assert.deepEqual(g.map((x) => [x.orgao, x.total.n]), [["DGPC", 2], ["SEDUC", 1], ["", 1]]);
    assert.equal(g[1]!.total.notaServico, 4);
  });
  test("somar atendimentos de uma lista de serviços", () => {
    const mapa = new Map([
      ["CIN", new Map([["2026-11-26", 100]])],
      ["Matrícula", new Map([["2026-11-26", 20]])],
      ["Outro", new Map([["2026-11-26", 5]])],
    ]);
    assert.equal(somarAtendimentos(mapa, "2026-11-26", "2026-11-26", ["CIN", "Matrícula"]), 120);
    assert.equal(somarAtendimentos(mapa, "2026-11-26", "2026-11-26"), 125);
    assert.equal(somarAtendimentos(mapa, "2026-11-26", "2026-11-26", []), 0);
  });
});

describe("periodoAnterior", () => {
  test("mesmo tamanho, imediatamente antes", () => {
    assert.deepEqual(periodoAnterior("2026-11-20", "2026-11-26"), { inicio: "2026-11-13", fim: "2026-11-19" });
    assert.deepEqual(periodoAnterior("2026-11-26", "2026-11-26"), { inicio: "2026-11-25", fim: "2026-11-25" });
  });
});
