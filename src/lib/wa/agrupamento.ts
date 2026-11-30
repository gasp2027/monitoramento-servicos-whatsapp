// Agrupamento das avaliações por dia e por serviço, usado nas abas Avaliações e Comentários.
// Só importa tipos (apagados na execução), para poder ser testado direto no Node.
import type { Avaliacao } from "./avaliacoes";

export type FaixaNota = "todas" | "criticas" | "neutras" | "promotoras";

export const FAIXAS: { id: FaixaNota; rotulo: string }[] = [
  { id: "todas", rotulo: "Todas as notas" },
  { id: "criticas", rotulo: "Críticas (0 a 6)" },
  { id: "neutras", rotulo: "Neutras (7 a 8)" },
  { id: "promotoras", rotulo: "Promotoras (9 a 10)" },
];

/** Faixa pela nota da execução do serviço; avaliação sem essa nota só entra em "todas". */
export function naFaixa(a: Pick<Avaliacao, "notaServico">, faixa: FaixaNota): boolean {
  if (faixa === "todas") return true;
  const n = a.notaServico;
  if (n === null) return false;
  if (faixa === "criticas") return n <= 6;
  if (faixa === "neutras") return n >= 7 && n <= 8;
  return n >= 9;
}

export interface Resumo {
  n: number;
  notaCanal: number | null;
  notaServico: number | null;
  /** comentários válidos para análise (exclui testes) */
  comentarios: number;
  /** dos comentários, os que têm sentimento classificado */
  classificados: number;
  positivos: number;
  neutros: number;
  negativos: number;
}

const media = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);

/** Média ponderada: cada avaliação conta uma vez (não é média das médias diárias). */
export function resumir(lista: Avaliacao[], comentarioValido: (a: Avaliacao) => boolean): Resumo {
  const coment = lista.filter(comentarioValido);
  const cont = (s: string) => coment.filter((a) => a.sentimento === s).length;
  const positivos = cont("positivo");
  const neutros = cont("neutro");
  const negativos = cont("negativo");
  return {
    n: lista.length,
    notaCanal: media(lista.filter((a) => a.notaCanal !== null).map((a) => a.notaCanal!)),
    notaServico: media(lista.filter((a) => a.notaServico !== null).map((a) => a.notaServico!)),
    comentarios: coment.length,
    classificados: positivos + neutros + negativos,
    positivos,
    neutros,
    negativos,
  };
}

export interface ServicoLinha {
  /** nome completo: é a chave que liga a avaliação ao serviço */
  nome: string;
  ordem: number;
  /** início do monitoramento (yyyy-mm-dd); vazio = sempre */
  inicio: string;
  ativo: boolean;
}

export interface GrupoDia {
  data: string;
  /** uma linha por serviço; resumo nulo = sem avaliações no dia */
  linhas: { servico: string; resumo: Resumo | null }[];
  total: Resumo;
}

export interface GrupoServico {
  servico: string;
  total: Resumo;
  dias: { data: string; resumo: Resumo }[];
}

/** Serviços na ordem do cadastro, mais os que só aparecem nas avaliações (no fim, por nome). */
export function ordenarServicos(servicos: ServicoLinha[], lista: Avaliacao[]): ServicoLinha[] {
  const conhecidos = new Set(servicos.map((s) => s.nome));
  const extras = [...new Set(lista.map((a) => a.servico))]
    .filter((n) => !conhecidos.has(n))
    .sort()
    .map((nome, i) => ({ nome, ordem: 10_000 + i, inicio: "", ativo: true }));
  return [...servicos].sort((a, b) => a.ordem - b.ordem).concat(extras);
}

/**
 * Por dia: do mais recente ao mais antigo. Num dia com avaliações aparecem todos os serviços já em
 * monitoramento (os sem avaliação com resumo nulo, exibido como "–"). Dia sem avaliações traz só o total.
 */
export function agruparPorDia(
  lista: Avaliacao[],
  servicos: ServicoLinha[],
  dias: string[],
  comentarioValido: (a: Avaliacao) => boolean,
  somenteServico?: string,
): GrupoDia[] {
  const ordem = ordenarServicos(servicos, lista).filter((s) => !somenteServico || s.nome === somenteServico);
  return [...new Set(dias)]
    .sort()
    .reverse()
    .map((data) => {
      const doDia = lista.filter((a) => a.data === data);
      const linhas = doDia.length
        ? ordem
            .filter((s) => doDia.some((a) => a.servico === s.nome) || (s.ativo && (!s.inicio || s.inicio <= data)))
            .map((s) => {
              const dele = doDia.filter((a) => a.servico === s.nome);
              return { servico: s.nome, resumo: dele.length ? resumir(dele, comentarioValido) : null };
            })
        : [];
      return { data, linhas, total: resumir(doDia, comentarioValido) };
    });
}

/** Por serviço: serviços sem avaliação no período entram com total vazio; dias do mais recente ao mais antigo. */
export function agruparPorServico(
  lista: Avaliacao[],
  servicos: ServicoLinha[],
  comentarioValido: (a: Avaliacao) => boolean,
  dataFim: string,
  somenteServico?: string,
): GrupoServico[] {
  return ordenarServicos(servicos, lista)
    .filter((s) => !somenteServico || s.nome === somenteServico)
    .filter((s) => lista.some((a) => a.servico === s.nome) || (s.ativo && (!s.inicio || s.inicio <= dataFim)))
    .map((s) => {
      const dele = lista.filter((a) => a.servico === s.nome);
      const datas = [...new Set(dele.map((a) => a.data))].sort().reverse();
      return {
        servico: s.nome,
        total: resumir(dele, comentarioValido),
        dias: datas.map((data) => ({ data, resumo: resumir(dele.filter((a) => a.data === data), comentarioValido) })),
      };
    });
}

/** Atendimentos (execuções) por serviço e dia: nome completo do serviço -> data -> quantidade. Ignora registros cancelados. */
export function atendimentosPorServicoDia(
  registros: { data: string; servicoId: string; quantidade: number; situacao: string }[],
  servicos: { id: string; nome: string }[],
): Map<string, Map<string, number>> {
  const nome = new Map(servicos.map((s) => [s.id, s.nome]));
  const out = new Map<string, Map<string, number>>();
  for (const r of registros) {
    if (r.situacao !== "ativo") continue;
    const n = nome.get(r.servicoId);
    if (!n) continue;
    const dias = out.get(n) ?? new Map<string, number>();
    dias.set(r.data, (dias.get(r.data) ?? 0) + r.quantidade);
    out.set(n, dias);
  }
  return out;
}

/** Soma dos atendimentos entre duas datas (inclusive), de um serviço, de uma lista de serviços ou de todos. */
export function somarAtendimentos(
  mapa: Map<string, Map<string, number>>,
  inicio: string,
  fim: string,
  servico?: string | string[],
): number {
  let total = 0;
  const so = Array.isArray(servico) ? new Set(servico) : servico ? new Set([servico]) : null;
  for (const [nome, dias] of mapa) {
    if (so && !so.has(nome)) continue;
    for (const [data, qtd] of dias) if (data >= inicio && data <= fim) total += qtd;
  }
  return total;
}

export interface OrgaoLinha {
  orgao: string;
  total: Resumo;
}

/**
 * Resumo das avaliações por órgão do serviço, do que tem mais avaliações para o que tem menos.
 * Serviço sem órgão cadastrado (ou fora do cadastro) fica em "" e vai ao fim.
 */
export function agruparPorOrgao(
  lista: Avaliacao[],
  orgaoPorServico: Map<string, string>,
  comentarioValido: (a: Avaliacao) => boolean,
): OrgaoLinha[] {
  const grupos = new Map<string, Avaliacao[]>();
  for (const a of lista) {
    const o = orgaoPorServico.get(a.servico) ?? "";
    const g = grupos.get(o) ?? [];
    g.push(a);
    grupos.set(o, g);
  }
  return [...grupos.entries()]
    .map(([orgao, itens]) => ({ orgao, total: resumir(itens, comentarioValido) }))
    .sort((x, y) => (x.orgao === "" ? 1 : y.orgao === "" ? -1 : y.total.n - x.total.n));
}

/** Avaliações como % dos atendimentos; nulo quando não há atendimentos para comparar. */
export function taxaAvaliacao(avaliacoes: number, atendimentos: number): number | null {
  return atendimentos > 0 ? (avaliacoes / atendimentos) * 100 : null;
}

const UM_DIA = 86_400_000;
const paraMs = (iso: string) => {
  const [a, m, d] = iso.split("-").map(Number);
  return Date.UTC(a!, m! - 1, d!);
};
const deMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Período imediatamente anterior, com o mesmo número de dias. */
export function periodoAnterior(inicio: string, fim: string): { inicio: string; fim: string } {
  const dias = Math.round((paraMs(fim) - paraMs(inicio)) / UM_DIA) + 1;
  return { inicio: deMs(paraMs(inicio) - dias * UM_DIA), fim: deMs(paraMs(inicio) - UM_DIA) };
}
