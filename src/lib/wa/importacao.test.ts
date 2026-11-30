import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { comentarioDeTeste, montarPrevia, similaridadeNomes } from "./importacao.ts";
import type { AvaliacaoBanco, AvaliacaoLida, ServicoBanco } from "./importacao.ts";

const CIN = "Solicitar Carteira de Identidade Nacional - CIN";
const CNH = "Solicitar Renovação da Carteira Nacional de Habilitação pelo WhatsApp";

const servicos: ServicoBanco[] = [
  { id: "svc-1", nome: CIN, id_externo: "1220", ordem: 1, inicio: "2026-08-03", situacao: "ativo" },
  { id: "svc-3", nome: CNH, id_externo: "2897", ordem: 3, inicio: "2026-08-03", situacao: "ativo" },
];
const word = { datas: ["2026-11-18"], linhas: [], avisos: [] };
const planilha = (avaliacoes: AvaliacaoLida[]) => ({
  avaliacoes,
  total: avaliacoes.length,
  descartes: { naoWhatsapp: 0, semNotaServico: 0, semServico: 0 },
});

const faixas = { canal_melhorar: [false, false, false, false], canal_porque: [false, false, false, false], canal_gostou: [false, false, false, false], servico_melhorar: [false, false, false], servico_porque: [false, false, false], servico_gostou: [false, false, false] };

const lida = (p: Partial<AvaliacaoLida>): AvaliacaoLida => ({
  id_resposta: "1",
  data: "2026-11-18",
  servico_original: CIN,
  id_servico: "1220",
  canal: "WhatsApp",
  nota_canal: 10,
  nota_servico: 10,
  comentario: "Foi ótimo o atendimento",
  ...faixas,
  ...p,
});
const noBanco = (p: Partial<AvaliacaoBanco>): AvaliacaoBanco => ({
  id_resposta: null,
  data: "2026-11-18",
  servico: CIN,
  nota_canal: 10,
  nota_servico: 10,
  comentario: "Foi ótimo o atendimento",
  ...faixas,
  ...p,
});

describe("Importação: não duplicar avaliações já existentes", () => {
  test("resposta com ID de um serviço e nome de outro reconhece a linha antiga gravada pelo nome (caso 966971)", () => {
    // Planilha: ID 1220 (CIN) com nome da CNH; o espaço no fim do comentário não conta.
    const nova = lida({ id_resposta: "966971", id_servico: "1220", servico_original: CNH, comentario: "Foi ótimo o atendimento " });
    // Banco: linha antiga, sem ID de resposta, gravada como CNH.
    const antiga = noBanco({ servico: CNH });
    const p = montarPrevia(word, planilha([nova]), servicos, [], [antiga]);
    assert.equal(p.avaliacoes.length, 0);
    assert.equal(p.resumoAvaliacoes.jaExistentes, 1);
  });

  test("sem linha antiga, a resposta entra uma vez e o ID do serviço prevalece", () => {
    const nova = lida({ id_resposta: "966971", id_servico: "1220", servico_original: CNH });
    const p = montarPrevia(word, planilha([nova]), servicos, [], []);
    assert.equal(p.avaliacoes.length, 1);
    assert.equal(p.avaliacoes[0].servico, CIN);
  });

  test("a linha antiga só vale uma vez: duas respostas iguais geram uma nova", () => {
    const a = lida({ id_resposta: "10", id_servico: "1220", servico_original: CNH });
    const b = lida({ id_resposta: "11", id_servico: "1220", servico_original: CNH });
    const p = montarPrevia(word, planilha([a, b]), servicos, [], [noBanco({ servico: CNH })]);
    assert.equal(p.resumoAvaliacoes.jaExistentes, 1);
    assert.equal(p.avaliacoes.length, 1);
  });

  test("avaliação igual em OUTRO serviço, sem conflito de ID e nome, continua sendo nova", () => {
    const daCnh = lida({ id_resposta: "20", id_servico: "2897", servico_original: CNH });
    const p = montarPrevia(word, planilha([daCnh]), servicos, [], [noBanco({ servico: CIN })]);
    assert.equal(p.avaliacoes.length, 1);
    assert.equal(p.resumoAvaliacoes.jaExistentes, 0);
  });

  test("resposta nova de conteúdo igual a outra que já tem ID no banco entra (não é duplicata)", () => {
    const igual = { comentario: "", nota_canal: 10, nota_servico: 10 };
    const nova = lida({ id_resposta: "41", ...igual });
    const p = montarPrevia(word, planilha([nova]), servicos, [], [noBanco({ id_resposta: "40", ...igual })]);
    assert.equal(p.avaliacoes.length, 1);
    assert.equal(p.resumoAvaliacoes.jaExistentes, 0);
  });

  test("o mesmo ID de resposta não entra duas vezes", () => {
    const a = lida({ id_resposta: "30" });
    const p = montarPrevia(word, planilha([a, a]), servicos, [], []);
    assert.equal(p.avaliacoes.length, 1);
  });
});

describe("Registro de teste (regra do Word)", () => {
  test("exclui 'teste' e o que começa com a palavra, sem diferenciar maiúsculas e espaços", () => {
    for (const c of ["teste", "Teste", "TESTE", " teste 1 ", "teste comentário", "teste - sistema", "teste (avaliação)", "teste123", "teste."]) {
      assert.equal(comentarioDeTeste(c), true, c);
    }
  });
  test("não exclui comentário real que só contém a palavra", () => {
    assert.equal(comentarioDeTeste("Fiz o teste e fui bem atendido"), false);
  });
});

describe("Importação: serviço com nome parecido", () => {
  const RETIRADA = "Reagendar Retirada de Medicamento";
  const cadastrados: ServicoBanco[] = [
    ...servicos,
    { id: "svc-7", nome: RETIRADA, id_externo: null, ordem: 7, inicio: "2026-11-25", situacao: "ativo" },
  ];
  const wordRetirada = { datas: ["2026-11-26"], linhas: [{ data: "2026-11-26", nome: "Reagendar Retirada do Medicamento", quantidade: 58 }], avisos: [] };

  test("'de' e 'do' contam como o mesmo nome; serviços diferentes não", () => {
    assert.equal(similaridadeNomes("Reagendar Retirada do Medicamento", RETIRADA), 1);
    assert.ok(similaridadeNomes(CIN, CNH) < 0.6);
  });

  test("nome novo parecido com um existente é sugerido, não vinculado automaticamente", () => {
    const p = montarPrevia(wordRetirada, planilha([]), cadastrados, [], []);
    assert.equal(p.novosServicos.length, 1);
    assert.deepEqual(p.novosServicos[0].parecido, { id: "svc-7", nome: RETIRADA });
  });

  test("com vínculo, a execução vai para o serviço existente e nenhum serviço é criado", () => {
    const p = montarPrevia(wordRetirada, planilha([]), cadastrados, [], [], { "reagendar retirada do medicamento": "svc-7" });
    assert.equal(p.novosServicos.length, 0);
    assert.equal(p.vinculados.length, 1);
    assert.ok(p.execucoes.some((e) => e.servicoId === "svc-7" && e.quantidade === 58));
  });
});
