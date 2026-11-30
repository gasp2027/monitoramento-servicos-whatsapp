import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { ORGAOS, noOrgao, orgaosDosServicos, rotuloOrgao, siglaOrgao } from "./orgaos.ts";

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
