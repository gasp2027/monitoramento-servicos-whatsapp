// Órgãos responsáveis pelos serviços. Só importa tipos, para poder ser testado direto no Node.

/** Órgãos já cadastrados (nome com a sigla entre parênteses, como na planilha "Serviços WhatsApp x Órgãos"). */
export const ORGAOS = [
  "Delegacia Geral da Polícia Civil do Estado de Goiás (DGPC)",
  "Controladoria-Geral do Estado de Goiás (CGE)",
  "Departamento Estadual de Trânsito (DETRAN)",
  "Secretaria de Estado do Meio Ambiente e Desenvolvimento Sustentável (SEMAD)",
  "Secretaria de Estado da Educação (SEDUC)",
  "Secretaria de Estado da Saúde (SES)",
];

/** Sigla do órgão (o que está entre parênteses no fim do nome); sem sigla, devolve o próprio nome. */
export function siglaOrgao(orgao: string): string {
  const m = orgao.match(/\(([^()]+)\)\s*$/);
  return m ? m[1]!.trim() : orgao.trim();
}

/** Rótulo para tabelas e filtros: serviço sem órgão aparece como "Sem órgão". */
export const rotuloOrgao = (orgao: string) => (orgao.trim() ? siglaOrgao(orgao) : "Sem órgão");

/** Órgãos distintos dos serviços, na ordem do primeiro serviço de cada um; ignora vazios. */
export function orgaosDosServicos(servicos: { orgao: string; ordem: number }[]): string[] {
  const vistos = new Set<string>();
  const out: string[] = [];
  for (const s of [...servicos].sort((a, b) => a.ordem - b.ordem)) {
    const o = s.orgao.trim();
    if (o && !vistos.has(o)) {
      vistos.add(o);
      out.push(o);
    }
  }
  return out;
}

/** Serviço entra no recorte do órgão escolhido ("todos" = sem filtro). */
export const noOrgao = (servico: { orgao: string }, filtro: string) => filtro === "todos" || servico.orgao === filtro;
