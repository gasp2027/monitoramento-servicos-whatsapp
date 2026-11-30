/**
 * Leitura dos arquivos diários (Word + planilha LimeSurvey) e montagem da prévia de importação.
 * Regras de negócio: ver o próprio documento Word diário e AGENTS.md.
 * Funções puras (sem rede), para poderem ser testadas.
 */
import { classificarSentimento } from "./sentimento.ts";

export interface LinhaWord {
  data: string; // yyyy-mm-dd
  nome: string;
  quantidade: number;
}
export interface ResultadoWord {
  datas: string[];
  linhas: LinhaWord[];
  avisos: string[];
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

const iso = (a: number, m: number, d: number) => `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

function datasDoTexto(t: string): string[] {
  const out: string[] = [];
  const re1 = /(\d{1,2})\s+de\s+([a-zç]+)\s+de\s+(\d{4})/gi;
  for (const m of t.matchAll(re1)) {
    const mes = MESES.indexOf(m[2].toLowerCase()) + 1;
    if (mes > 0) out.push(iso(+m[3], mes, +m[1]));
  }
  const re2 = /(\d{1,2})\/(\d{1,2})\/(\d{4})/g;
  for (const m of t.matchAll(re2)) out.push(iso(+m[3], +m[2], +m[1]));
  return out;
}

/** Converte o conteúdo de uma célula numérica ("929.00", 929, "1.234") em inteiro; null se não for número. */
export function paraInteiro(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v) : null;
  const t = String(v).trim().replace(/\s/g, "");
  if (/^\d+$/.test(t)) return Number(t);
  if (/^\d+\.\d{1,2}$/.test(t)) return Math.round(Number(t)); // 929.00
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) return Math.round(Number(t.replace(/\./g, "").replace(",", "."))); // 1.234,00
  if (/^\d+,\d{1,2}$/.test(t)) return Math.round(Number(t.replace(",", ".")));
  return null;
}

const norm0 = (c: unknown) => String(c ?? "").trim().toLowerCase();

/** A planilha é o Bigdata (quantitativos por serviço e canal)? */
export function ehBigdata(linhas: unknown[][]): boolean {
  return linhas.slice(0, 5).some((r) => norm0(r[0]) === "canal" && r.some((c) => norm0(c) === "whatsapp"));
}

/** A planilha é a exportação de avaliações dos Canais Digitais (LimeSurvey)? */
export function ehCanaisDigitais(linhas: unknown[][]): boolean {
  return norm0(linhas[0]?.[0]).startsWith("id da resposta");
}

/**
 * Lê o Bigdata: usa só a coluna do canal WhatsApp (hoje, coluna D) e ignora linhas sem valor nesse canal e a linha
 * "Total". A data vem da célula "Filtros aplicados"; o export precisa cobrir um único dia.
 */
export function lerBigdata(linhas: unknown[][]): ResultadoWord {
  const avisos: string[] = [];
  const iCab = linhas.findIndex((r) => norm0(r[0]) === "canal" && r.some((c) => norm0(c) === "whatsapp"));
  if (iCab < 0) {
    return { datas: [], linhas: [], avisos: ["Não encontrei a coluna WhatsApp no Bigdata (cabeçalho com Canal / APP / Web / WhatsApp)."] };
  }
  const col = linhas[iCab].findIndex((c) => norm0(c) === "whatsapp");

  let data = "";
  const filtro = linhas.map((r) => String(r[0] ?? "")).find((t) => /^filtros aplicados/i.test(t.trim()));
  if (filtro) {
    // "data_completa é igual a ou está depois de <início> e está antes de <fim, exclusivo>"
    const linhaPeriodo = filtro.split(/\r?\n/).find((l) => /depois de|igual a|antes de/i.test(l)) ?? filtro;
    const datas = datasDoTexto(linhaPeriodo);
    if (datas.length) {
      data = datas[0];
      if (datas.length > 1) {
        const dias = (Date.parse(datas[1]) - Date.parse(data)) / 86400000;
        if (dias > 1) {
          return {
            datas: [],
            linhas: [],
            avisos: [
              `O Bigdata cobre ${dias} dias (${data.split("-").reverse().join("/")} em diante). Exporte um dia por vez, pois a planilha traz a soma do período.`,
            ],
          };
        }
      }
    }
  }
  if (!data) {
    return { datas: [], linhas: [], avisos: ['Não consegui identificar a data no Bigdata (célula "Filtros aplicados").'] };
  }

  const out: LinhaWord[] = [];
  for (const r of linhas.slice(iCab + 1)) {
    const nome = String(r[0] ?? "").trim();
    if (!nome || /^total$/i.test(nome) || /^filtros aplicados/i.test(nome) || /^nome servi/i.test(nome)) continue;
    const q = paraInteiro(r[col]);
    if (q === null) {
      if (r[col] !== null && r[col] !== undefined && String(r[col]).trim() !== "") {
        avisos.push(`Valor não numérico em "${nome}": ${String(r[col])}.`);
      }
      continue;
    }
    out.push({ data, nome, quantidade: q });
  }
  if (!out.length) avisos.push("Nenhum atendimento do WhatsApp encontrado no Bigdata.");
  return { datas: out.length ? [data] : [], linhas: out, avisos };
}

/* ------------------------------ planilha ------------------------------ */

export interface AvaliacaoLida {
  id_resposta: string;
  data: string;
  servico_original: string;
  id_servico: string;
  canal: string;
  nota_canal: number | null;
  nota_servico: number | null;
  canal_melhorar: boolean[];
  canal_porque: boolean[];
  canal_gostou: boolean[];
  servico_melhorar: boolean[];
  servico_porque: boolean[];
  servico_gostou: boolean[];
  comentario: string;
}
export interface ResultadoPlanilha {
  avaliacoes: AvaliacaoLida[];
  total: number;
  descartes: { naoWhatsapp: number; semNotaServico: number; semServico: number };
}

const marcada = (v: unknown) => String(v ?? "").trim() !== "";
const nota = (v: unknown): number | null => {
  const s = String(v ?? "").trim();
  if (s === "") return null;
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) ? n : null;
};
const faixa = (r: unknown[], ini: number, n: number) => Array.from({ length: n }, (_, i) => marcada(r[ini + i]));

/** Nome do serviço pode vir como JSON (coluna AP) com idServico/nomeServico. */
function servicoDaLinha(idBruto: unknown, nomeBruto: unknown): { id: string; nome: string } {
  let id = String(idBruto ?? "").trim();
  let nome = String(nomeBruto ?? "").trim();
  if (nome.startsWith("{")) {
    try {
      const o = JSON.parse(nome) as { idServico?: unknown; nomeServico?: unknown };
      nome = String(o.nomeServico ?? "").trim();
      if (!id && o.idServico != null) id = String(o.idServico).trim();
    } catch {
      /* mantém como veio */
    }
  }
  return { id, nome: nome.replace(/\s+/g, " ") };
}

/**
 * Linhas da planilha (primeira linha = cabeçalho). Colunas pelas letras do documento Word:
 * G data da última ação · J nota do canal · K–V critérios do canal · W nota do serviço ·
 * X–AH critérios do serviço · AI comentário · AJ canal · AK protocolo · AO ID do serviço · AP nome do serviço.
 */
export function lerPlanilha(linhas: unknown[][]): ResultadoPlanilha {
  const descartes = { naoWhatsapp: 0, semNotaServico: 0, semServico: 0 };
  const avaliacoes: AvaliacaoLida[] = [];
  const dados = linhas.slice(1).filter((r) => r.some((c) => c != null && String(c).trim() !== ""));
  for (const r of dados) {
    const canal = String(r[35] ?? "").trim();
    if (canal.toUpperCase() !== "WHATSAPP") {
      descartes.naoWhatsapp++;
      continue;
    }
    if (nota(r[22]) === null) {
      descartes.semNotaServico++;
      continue;
    }
    const sv = servicoDaLinha(r[40], r[41]);
    if (!sv.nome) {
      descartes.semServico++;
      continue;
    }
    const dataBruta = String(r[6] ?? "").trim();
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dataBruta);
    if (!m) continue;
    avaliacoes.push({
      id_resposta: String(r[0] ?? "").trim(),
      data: `${m[1]}-${m[2]}-${m[3]}`,
      servico_original: sv.nome,
      id_servico: sv.id,
      canal: "WhatsApp",
      nota_canal: nota(r[9]),
      nota_servico: nota(r[22]),
      canal_melhorar: faixa(r, 10, 4),
      canal_porque: faixa(r, 14, 4),
      canal_gostou: faixa(r, 18, 4),
      servico_melhorar: faixa(r, 23, 3),
      servico_porque: faixa(r, 26, 3),
      servico_gostou: faixa(r, 29, 3),
      comentario: String(r[34] ?? "").replace(/\r\n?/g, "\n"),
    });
  }
  return { avaliacoes, total: dados.length, descartes };
}

/* --------------------------- prévia / conferência --------------------------- */

export interface ServicoBanco {
  id: string;
  inicio?: string;
  situacao?: string;
  nome: string;
  id_externo: string | null;
  ordem: number;
}
export interface ExecucaoBanco {
  data: string;
  servico_id: string;
  quantidade: number;
}
export interface AvaliacaoBanco {
  id_resposta: string | null;
  data: string;
  servico: string;
  nota_canal: number | null;
  nota_servico: number | null;
  comentario: string;
  canal_melhorar: boolean[];
  canal_porque: boolean[];
  canal_gostou: boolean[];
  servico_melhorar: boolean[];
  servico_porque: boolean[];
  servico_gostou: boolean[];
}

const normNome = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").replace(/[–—]/g, "-").trim().toLowerCase();

const PALAVRAS_VAZIAS = new Set(["de", "do", "da", "dos", "das", "e", "a", "o", "as", "os", "na", "no", "nas", "nos", "em", "para", "ao", "com", "por"]);
const tokensNome = (s: string) =>
  new Set(
    normNome(s)
      .replace(/[^a-z0-9 ]/g, " ")
      .split(" ")
      .filter((t) => t && !PALAVRAS_VAZIAS.has(t)),
  );

/** Semelhança (0 a 1) entre dois nomes de serviço, ignorando acento, caixa e palavras de ligação (de/do/da...). */
export function similaridadeNomes(a: string, b: string): number {
  const ta = tokensNome(a);
  const tb = tokensNome(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let comuns = 0;
  for (const t of ta) if (tb.has(t)) comuns++;
  return comuns / (ta.size + tb.size - comuns);
}

const LIMITE_PARECIDO = 0.6;

/** Registros de teste: comentário que começa com "teste" (sem diferenciar maiúsculas/espaços). */
export const comentarioDeTeste = (c: string) => /^\s*teste/i.test(c);

type ParaImpressao = Pick<
  AvaliacaoLida,
  "data" | "nota_canal" | "nota_servico" | "comentario" | "canal_melhorar" | "canal_porque" | "canal_gostou" | "servico_melhorar" | "servico_porque" | "servico_gostou"
> & { servico: string };

/** Impressão digital de uma avaliação, para reconhecer as já existentes mesmo sem ID de resposta. */
export const impressao = (a: ParaImpressao) =>
  [
    a.data,
    normNome(a.servico),
    a.nota_canal ?? "",
    a.nota_servico ?? "",
    a.comentario.trim(),
    [a.canal_melhorar, a.canal_porque, a.canal_gostou, a.servico_melhorar, a.servico_porque, a.servico_gostou]
      .map((f) => f.map((x) => (x ? 1 : 0)).join(""))
      .join("."),
  ].join("|");

export interface LinhaExecucao {
  data: string;
  nomeWord: string;
  servicoId: string;
  quantidade: number;
  atual: number | null; // valor já no banco
  implicito?: boolean; // serviço monitorado sem linha no Bigdata: lançado como 0
  situacao: "nova" | "igual" | "diferente";
}
export interface NovoServico {
  chave: string;
  nome: string;
  id: string;
  id_externo: string | null;
  inicio: string;
  /** Serviço já cadastrado com nome muito parecido (possível mesmo serviço escrito de outro jeito). */
  parecido: { id: string; nome: string } | null;
}
export interface AvaliacaoPronta extends AvaliacaoLida {
  servico: string;
  sentimento: string;
}
export interface Previa {
  datas: string[];
  execucoes: LinhaExecucao[];
  novosServicos: NovoServico[];
  /** Nomes do Word ligados a um serviço já cadastrado de nome parecido (nenhum serviço novo é criado). */
  vinculados: { chave: string; nome: string; servico: { id: string; nome: string } }[];
  avaliacoes: AvaliacaoPronta[]; // somente as que serão incluídas
  resumoAvaliacoes: {
    lidas: number;
    novas: number;
    jaExistentes: number;
    foraDasDatas: number;
    servicoNaoMonitorado: number;
    comentarios: number;
    testes: number;
    descartes: ResultadoPlanilha["descartes"];
    porDia: Record<string, number>;
    porServico: Record<string, number>;
    sentimentos: Record<string, number>;
  };
  avisos: string[];
}

export function montarPrevia(
  word: ResultadoWord,
  planilha: ResultadoPlanilha,
  servicos: ServicoBanco[],
  execucoes: ExecucaoBanco[],
  avaliacoesExistentes: AvaliacaoBanco[],
  /** chave normalizada do nome no Word -> id de serviço existente a usar no lugar de cadastrar um novo */
  vinculos: Record<string, string> = {},
): Previa {
  const avisos = [...word.avisos];
  const porNome = new Map(servicos.map((s) => [normNome(s.nome), s]));
  const porId = new Map(servicos.map((s) => [s.id, s]));
  const porExterno = new Map(servicos.filter((s) => s.id_externo).map((s) => [s.id_externo as string, s]));
  const idExtPorNome = new Map(planilha.avaliacoes.map((a) => [normNome(a.servico_original), a.id_servico]));

  const novos = new Map<string, NovoServico>();
  let prox = Math.max(0, ...servicos.map((s) => Number(/^svc-(\d+)$/.exec(s.id)?.[1] ?? 0))) + 1;
  const linhasExec: LinhaExecucao[] = [];
  const vinculados: Previa["vinculados"] = [];
  for (const l of word.linhas) {
    const chave = normNome(l.nome);
    const ext = idExtPorNome.get(chave) ?? null;
    const exato = porNome.get(chave) ?? (ext ? porExterno.get(ext) : undefined);
    const alvo = !exato && vinculos[chave] ? porId.get(vinculos[chave]) : undefined;
    if (alvo && !vinculados.some((v) => v.chave === chave)) {
      vinculados.push({ chave, nome: l.nome, servico: { id: alvo.id, nome: alvo.nome } });
    }
    const s = exato ?? alvo;
    if (!s && !novos.has(chave)) {
      let melhor: { s: ServicoBanco; v: number } | null = null;
      for (const c of servicos) {
        const v = similaridadeNomes(l.nome, c.nome);
        if (v >= LIMITE_PARECIDO && (!melhor || v > melhor.v)) melhor = { s: c, v };
      }
      novos.set(chave, {
        chave,
        nome: l.nome,
        id: `svc-${prox++}`,
        id_externo: ext,
        inicio: l.data,
        parecido: melhor ? { id: melhor.s.id, nome: melhor.s.nome } : null,
      });
    }
    const servicoId = s ? s.id : novos.get(chave)!.id;
    const atual = s ? (execucoes.find((e) => e.data === l.data && e.servico_id === s.id)?.quantidade ?? null) : null;
    linhasExec.push({
      data: l.data,
      nomeWord: l.nome,
      servicoId,
      quantidade: l.quantidade,
      atual,
      situacao: atual === null ? "nova" : atual === l.quantidade ? "igual" : "diferente",
    });
  }

  // Serviço monitorado que não aparece no Bigdata no dia = nenhuma execução no WhatsApp (0)
  for (const d of word.datas) {
    for (const sv of servicos) {
      if (sv.inicio && sv.inicio > d) continue;
      if (sv.situacao && sv.situacao !== "ativo") continue;
      if (linhasExec.some((l) => l.data === d && l.servicoId === sv.id)) continue;
      const atual = execucoes.find((e) => e.data === d && e.servico_id === sv.id)?.quantidade ?? null;
      linhasExec.push({
        data: d,
        nomeWord: sv.nome,
        servicoId: sv.id,
        quantidade: 0,
        atual,
        implicito: true,
        situacao: atual === null ? "nova" : atual === 0 ? "igual" : "diferente",
      });
    }
  }

  const canonico = new Map<string, string>();
  for (const s of servicos) {
    canonico.set(normNome(s.nome), s.nome);
    if (s.id_externo) canonico.set(`id:${s.id_externo}`, s.nome);
  }
  for (const n of novos.values()) {
    canonico.set(n.chave, n.nome);
    if (n.id_externo) canonico.set(`id:${n.id_externo}`, n.nome);
  }
  // Nomes vinculados a um serviço existente: avaliações com esse nome passam a usar o nome cadastrado
  for (const [chave, id] of Object.entries(vinculos)) {
    const alvo = porId.get(id);
    if (alvo && !canonico.has(chave)) canonico.set(chave, alvo.nome);
  }

  const datasSet = new Set(word.datas);
  const existentesPorImp = new Map<string, number>();
  const existentesIds = new Set<string>();
  for (const e of avaliacoesExistentes) {
    // Linha com ID de resposta só é reconhecida pelo ID: respostas diferentes podem ter o mesmo conteúdo
    // (mesma nota, sem comentário) e não são duplicatas.
    if (e.id_resposta) {
      existentesIds.add(e.id_resposta);
      continue;
    }
    const k = impressao(e);
    existentesPorImp.set(k, (existentesPorImp.get(k) ?? 0) + 1);
  }

  let conflitoIdNome = 0;
  let foraDasDatas = 0,
    naoMonit = 0,
    jaExistentes = 0,
    testes = 0,
    comentarios = 0;
  const prontas: AvaliacaoPronta[] = [];
  const vistosNoArquivo = new Set<string>();
  const consumo = new Map<string, number>();
  for (const a of planilha.avaliacoes) {
    if (!datasSet.has(a.data)) {
      foraDasDatas++;
      continue;
    }
    const porId = canonico.get(`id:${a.id_servico}`);
    const porNomeCan = canonico.get(normNome(a.servico_original));
    if (porId && porNomeCan && porId !== porNomeCan) conflitoIdNome++;
    const nome = porId ?? porNomeCan;
    if (!nome) {
      naoMonit++;
      continue;
    }
    if (a.id_resposta && (existentesIds.has(a.id_resposta) || vistosNoArquivo.has(a.id_resposta))) {
      jaExistentes++;
      continue;
    }
    // Impressão digital com o serviço pelo ID e, se o nome da planilha apontar para outro serviço, também com
    // esse outro: linhas antigas, sem ID de resposta, foram gravadas pelo nome e seriam duplicadas pelo ID.
    const nomesPossiveis = porNomeCan && porNomeCan !== nome ? [nome, porNomeCan] : [nome];
    const kExistente = nomesPossiveis
      .map((n) => impressao({ ...a, servico: n }))
      .find((k) => (consumo.get(k) ?? 0) < (existentesPorImp.get(k) ?? 0));
    if (kExistente) {
      consumo.set(kExistente, (consumo.get(kExistente) ?? 0) + 1);
      jaExistentes++;
      continue;
    }
    if (a.id_resposta) vistosNoArquivo.add(a.id_resposta);
    const temTexto = a.comentario.trim() !== "";
    const teste = temTexto && comentarioDeTeste(a.comentario);
    if (teste) testes++;
    else if (temTexto) comentarios++;
    prontas.push({
      ...a,
      servico: nome,
      sentimento:
        temTexto && !teste ? classificarSentimento(a.comentario, { canal: a.nota_canal, servico: a.nota_servico }) : "",
    });
  }

  const porDia: Record<string, number> = {};
  const porServico: Record<string, number> = {};
  const sentimentos: Record<string, number> = { positivo: 0, neutro: 0, negativo: 0 };
  for (const a of prontas) {
    porDia[a.data] = (porDia[a.data] ?? 0) + 1;
    porServico[a.servico] = (porServico[a.servico] ?? 0) + 1;
    if (a.sentimento) sentimentos[a.sentimento] = (sentimentos[a.sentimento] ?? 0) + 1;
  }
  if (conflitoIdNome)
    avisos.push(
      `${conflitoIdNome} avaliação(ões) trazem o ID de um serviço e o nome de outro; foi seguido o ID (regra do documento Word). Confira na prévia.`,
    );
  if (foraDasDatas) avisos.push(`${foraDasDatas} avaliação(ões) da planilha têm data fora das datas do Word e não serão incluídas.`);
  if (naoMonit) avisos.push(`${naoMonit} avaliação(ões) são de serviços que não estão no monitoramento e foram ignoradas.`);

  return {
    datas: word.datas,
    execucoes: linhasExec,
    novosServicos: [...novos.values()],
    vinculados,
    avaliacoes: prontas,
    resumoAvaliacoes: {
      lidas: planilha.total,
      novas: prontas.length,
      jaExistentes,
      foraDasDatas,
      servicoNaoMonitorado: naoMonit,
      comentarios,
      testes,
      descartes: planilha.descartes,
      porDia,
      porServico,
      sentimentos,
    },
    avisos,
  };
}
