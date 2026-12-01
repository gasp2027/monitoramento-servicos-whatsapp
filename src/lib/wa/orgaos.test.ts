import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { ORGAOS, montarOrgao, noOrgao, orgaoNoFormato, orgaosDosServicos, rotuloOrgao, siglaOrgao } from "./orgaos.ts";

describe("siglaOrgao", () => {
  test("pega a sigla entre parênteses no fim do nome", () => {
    assert.equal(siglaOrgao("Secretaria de Estado da Saúde (SES)"), "SES");
    assert.equal(siglaOrgao("Controladoria-Geral do Estado de Goiás (CGE) "), "CGE");
  });
  test("sem sigla, devolve o nome", () => {
    assert.equal(siglaOrgao("Ouvidoria Geral"), "Ouvidoria Geral");
  });
  test("todos os órgãos da lista têm sigla", () => {
    for (const o of ORGAOS) assert.match(siglaOrgao(o), /^[A-Z]{2,}$/);
  });
  test("rótulo de serviço sem órgão", () => {
    assert.equal(rotuloOrgao(""), "Sem órgão");
    assert.equal(rotuloOrgao("Departamento Estadual de Trânsito (DETRAN)"), "DETRAN");
  });
});

describe("montarOrgao", () => {
  test("monta Nome (SIGLA)", () => {
    assert.deepEqual(montarOrgao("Saneamento de Goiás S.A.", "saneago"), { valor: "Saneamento de Goiás S.A. (SANEAGO)", erro: null });
  });
  test("não duplica quando o usuário cola 'SIGLA - Nome' ou já inclui (SIGLA)", () => {
    assert.equal(montarOrgao("SANEAGO - Saneamento de Goiás S.A.", "SANEAGO").valor, "Saneamento de Goiás S.A. (SANEAGO)");
    assert.equal(montarOrgao("Saneamento de Goiás S.A. (SANEAGO)", "SANEAGO").valor, "Saneamento de Goiás S.A. (SANEAGO)");
  });
  test("recusa sigla inválida ou nome vazio/igual à sigla", () => {
    assert.ok(montarOrgao("Saneamento", "").erro);
    assert.ok(montarOrgao("Saneamento", "SANE AGO").erro);
    assert.ok(montarOrgao("", "SES").erro);
    assert.ok(montarOrgao("SES", "SES").erro);
  });
  test("orgaoNoFormato", () => {
    assert.ok(orgaoNoFormato("Secretaria de Estado da Saúde (SES)"));
    assert.ok(!orgaoNoFormato("SANEAGO - Saneamento de Goiás S.A."));
    assert.ok(!orgaoNoFormato(""));
  });
});

describe("orgaosDosServicos", () => {
  test("distintos, na ordem do primeiro serviço, sem vazios", () => {
    const l = [
      { orgao: "B (B)", ordem: 3 },
      { orgao: "A (A)", ordem: 1 },
      { orgao: "", ordem: 2 },
      { orgao: "A (A)", ordem: 4 },
    ];
    assert.deepEqual(orgaosDosServicos(l), ["A (A)", "B (B)"]);
  });
});

describe("noOrgao", () => {
  test("'todos' deixa passar; senão, só o órgão escolhido", () => {
    assert.ok(noOrgao({ orgao: "X (X)" }, "todos"));
    assert.ok(noOrgao({ orgao: "X (X)" }, "X (X)"));
    assert.ok(!noOrgao({ orgao: "Y (Y)" }, "X (X)"));
  });
});
