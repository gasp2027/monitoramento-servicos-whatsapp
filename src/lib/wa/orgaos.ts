// Órgãos responsáveis pelos serviços. Só importa tipos, para poder ser testado direto no Node.

/** Órgãos já cadastrados (nome com a sigla entre parênteses, como na planilha "Serviços WhatsApp x Órgãos"). */
export const ORGAOS = [
  "Delegacia Geral da Polícia Civil do Estado de Goiás (DGPC)",
  "Controladoria-Geral do Estado de Goiás (CGE)",
  "Departamento Estadual de Trânsito (DETRAN)",
  "Secretaria de Estado do Meio Ambiente e Desenvolvimento Sustentável (SEMAD)",
  "Secretaria de Estado da Educação (SEDUC)",
  "Secretaria de Estado da Saúde (SES)",
  "Saneamento de Goiás S.A. (SANEAGO)",
];

/** Sigla válida: 2 a 15 letras/números, sem espaços (ex.: SES, SANEAGO). */
export const SIGLA_VALIDA = /^[A-Z0-9]{2,15}$/;

/**
 * Monta o órgão no formato "Nome (SIGLA)" a partir de nome e sigla digitados separadamente.
 * Impede o erro de colar "SIGLA - Nome" nos dois campos: tira a sigla repetida no começo/fim do nome.
 */
export function montarOrgao(nome: string, sigla: string): { valor: string; erro: string | null } {
  const s = sigla.trim().toUpperCase();
  if (!SIGLA_VALIDA.test(s)) return { valor: "", erro: "Informe a sigla (2 a 15 letras ou números, sem espaços)." };
  let n = nome.trim().replace(/\s+/g, " ");
  // remove "(SIGLA)" no fim e "SIGLA - " / "SIGLA — " no começo, se o usuário repetiu
  n = n.replace(/\s*\([^()]*\)\s*$/, "").trim();
  n = n.replace(new RegExp(`^${s}\\s*[-–—:]\\s*`, "i"), "").trim();
  if (n.length < 3) return { valor: "", erro: "Informe o nome do órgão por extenso." };
  if (n.toUpperCase() === s) return { valor: "", erro: "O nome do órgão não pode ser só a sigla." };
  return { valor: `${n} (${s})`, erro: null };
}

/** Órgão já gravado no formato "Nome (SIGLA)"? */
export const orgaoNoFormato = (orgao: string) => /\S.*\s\([A-Z0-9]{2,15}\)$/.test(orgao.trim());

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
