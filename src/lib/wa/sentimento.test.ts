import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { classificarSentimento } from "./sentimento.ts";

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
