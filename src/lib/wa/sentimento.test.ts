import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { classificarSentimento } from "./sentimento.ts";

// Casos reais que divergiam do painel anterior (rótulos do painel anterior).
const casos: [string, "positivo" | "neutro" | "negativo"][] = [
  ["Atendimento impecável", "positivo"],
  ["Funciona bem", "positivo"],
  ["Uau! Vocês arrasaram.", "positivo"],
  ["Ficou muito mais fácil", "positivo"],
  ["Muito obrigada", "positivo"],
  ["Ok", "neutro"],
  ["Nada a reclamar, tudo ótimo", "positivo"],
  ["Não consigo realizar o que preciso", "negativo"],
  ["Não teve solução para o que fui buscar", "negativo"],
  ["A dois dias tenho tentado agendar sem sucesso", "negativo"],
  ["Nunca tem vaga", "negativo"],
  ["Espero que resolva meu problema", "neutro"],
  ["Pegaram meus dados e fizeram o protocolo, espero que meu problema seja solucionado", "neutro"],
];

describe("classificarSentimento (calibrado com o painel anterior)", () => {
  for (const [texto, esperado] of casos) {
    test(texto.slice(0, 60), () => {
      assert.equal(classificarSentimento(texto), esperado);
    });
  }

  test("comentário vazio não é classificado", () => {
    assert.equal(classificarSentimento("   "), "");
  });
});

describe("Classificação de sentimento", () => {
  test("comentário válido de um só caractere fica neutro (não fica sem classificação)", () => {
    assert.equal(classificarSentimento("K"), "neutro");
    assert.equal(classificarSentimento("."), "neutro");
    assert.equal(classificarSentimento(" . "), "neutro");
  });

  test("só o comentário realmente vazio fica sem classificação", () => {
    assert.equal(classificarSentimento(""), "");
    assert.equal(classificarSentimento("   "), "");
  });

  test("mantém a classificação dos casos claros", () => {
    assert.equal(classificarSentimento("Ótimo atendimento"), "positivo");
    assert.equal(classificarSentimento("Péssimo atendimento"), "negativo");
  });
});
