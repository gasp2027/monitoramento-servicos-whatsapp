import { useMemo } from "react";
import { useAppState } from "./store";
import { noOrgao } from "./orgaos";
import { DATA_INICIAL, type AppState, type Registro, type Servico } from "./types";

export const fmtData = (iso: string) => {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
};

export const fmtDataCurta = (iso: string) => {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
};

export const fmtDataHora = (iso: string | null) => {
  if (!iso) return "—";
  const dt = new Date(iso);
  return dt.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "UTC" });
};

export const fmtNum = (n: number) => n.toLocaleString("pt-BR");
export const fmtPct = (n: number) =>
  `${n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

/** Dois espaços inseparáveis (o HTML juntaria espaços comuns) entre a quantidade e o percentual. */
export const SEP_QTD_PCT = "  ";
/** Padrão de exibição de quantidade com percentual: "2.283  (67,4%)". */
export const fmtQtdPct = (qtd: number, pct: number) => `${fmtNum(qtd)}${SEP_QTD_PCT}(${fmtPct(pct)})`;

export function addDays(iso: string, days: number) {
  const dt = new Date(`${iso}T12:00:00`);
  dt.setDate(dt.getDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function diffDays(a: string, b: string) {
  const d1 = new Date(`${a}T12:00:00`).getTime();
  const d2 = new Date(`${b}T12:00:00`).getTime();
  return Math.round((d2 - d1) / 86400000);
}

export function rangeDatas(inicio: string, fim: string) {
  const out: string[] = [];
  if (diffDays(inicio, fim) < 0) return out;
  let cur = inicio;
  while (diffDays(cur, fim) >= 0) {
    out.push(cur);
    cur = addDays(cur, 1);
  }
  return out;
}

export function variacao(atual: number, anterior: number | null) {
  if (anterior === null) {
    return { absoluta: null, percentual: null, texto: "Não há dados anteriores disponíveis para comparação." };
  }
  const absoluta = atual - anterior;
  if (anterior === 0) {
    return { absoluta, percentual: null, texto: "Variação percentual não calculável." };
  }
  const percentual = (absoluta / anterior) * 100;
  const dir = absoluta > 0 ? "Aumento" : absoluta < 0 ? "Redução" : "Estabilidade";
  return { absoluta, percentual, texto: `${dir} de ${fmtPct(Math.abs(percentual))}` };
}

export const CORES = [
  "var(--service-1)",
  "var(--service-2)",
  "var(--service-3)",
  "var(--service-4)",
  "var(--service-5)",
  "var(--service-6)",
  "var(--service-6)",
];

export function corServico(servicos: Servico[], id: string) {
  const i = servicos.findIndex((s) => s.id === id);
  return CORES[i % CORES.length] ?? CORES[0]!;
}

export interface Derived {
  servicos: Servico[];
  servicosVisiveis: Servico[];
  registrosAtivos: Registro[];
  registrosFiltrados: Registro[];
  datasComRegistro: string[];
  datasNoPeriodo: string[];
  datasSemLancamento: string[];
  ultimaData: string | null;
  totalPeriodo: number;
  totalUltimoDia: number;
  totalAcumuladoGeral: number;
  mediaDiaria: number;
  totaisPorDia: Array<{ data: string; total: number }>;
  serieDiariaPorServico: Array<Record<string, number | string | null>>;
  serieAcumulada: Array<Record<string, number | string>>;
  porServico: Array<{
    servico: Servico;
    total: number;
    media: number;
    participacao: number;
    totalAnterior: number;
  }>;
  porOrgao: Array<{
    orgao: string;
    servicos: number;
    total: number;
    media: number;
    participacao: number;
  }>;
  quantidade: (data: string, servicoId: string) => number | null;
  temAusencia: boolean;
}

export function computeDerived(state: AppState): Derived {
  const { servicos, registros, filtros } = state;
  const registrosAtivos = registros.filter((r) => r.situacao === "ativo");

  const ordenados = [...servicos].sort((a, b) => a.ordem - b.ordem);
  const servicosVisiveis = ordenados.filter((s) => {
    if (filtros.servicoId !== "todos" && s.id !== filtros.servicoId) return false;
    if (!noOrgao(s, filtros.orgao)) return false;
    if (filtros.situacaoServico !== "todas" && s.situacao !== filtros.situacaoServico)
      return false;
    return true;
  });
  const idsVisiveis = new Set(servicosVisiveis.map((s) => s.id));

  const registrosFiltrados = registrosAtivos.filter(
    (r) =>
      idsVisiveis.has(r.servicoId) &&
      r.data >= filtros.dataInicio &&
      r.data <= filtros.dataFim &&
      (filtros.origem === "todas" || r.origem === filtros.origem),
  );

  const mapa = new Map<string, number>();
  registrosFiltrados.forEach((r) => mapa.set(`${r.data}|${r.servicoId}`, r.quantidade));
  const quantidade = (data: string, servicoId: string) => {
    const v = mapa.get(`${data}|${servicoId}`);
    return v === undefined ? null : v;
  };

  const datasComRegistro = [...new Set(registrosFiltrados.map((r) => r.data))].sort();
  const datasNoPeriodo = rangeDatas(filtros.dataInicio, filtros.dataFim);
  const datasSemLancamento = datasNoPeriodo.filter((d) => !datasComRegistro.includes(d));

  const totaisPorDia = datasComRegistro.map((data) => ({
    data,
    total: registrosFiltrados
      .filter((r) => r.data === data)
      .reduce((acc, r) => acc + r.quantidade, 0),
  }));

  const totalPeriodo = totaisPorDia.reduce((a, b) => a + b.total, 0);
  const mediaDiaria = datasComRegistro.length ? totalPeriodo / datasComRegistro.length : 0;

  const todasDatas = [...new Set(registrosAtivos.map((r) => r.data))].sort();
  const ultimaData = todasDatas.length ? todasDatas[todasDatas.length - 1]! : null;
  const totalUltimoDia = ultimaData
    ? registrosAtivos.filter((r) => r.data === ultimaData).reduce((a, r) => a + r.quantidade, 0)
    : 0;
  const totalAcumuladoGeral = registrosAtivos
    .filter((r) => r.data >= DATA_INICIAL)
    .reduce((a, r) => a + r.quantidade, 0);

  const serieDiariaPorServico = datasComRegistro.map((data) => {
    const row: Record<string, number | string | null> = { data, rotulo: fmtDataCurta(data) };
    servicosVisiveis.forEach((s) => {
      row[s.id] = quantidade(data, s.id);
    });
    row["__total"] = totaisPorDia.find((t) => t.data === data)?.total ?? 0;
    return row;
  });

  const acumuladores: Record<string, number> = {};
  let acumGeral = 0;
  const serieAcumulada = datasComRegistro.map((data) => {
    const row: Record<string, number | string> = { data, rotulo: fmtDataCurta(data) };
    servicosVisiveis.forEach((s) => {
      acumuladores[s.id] = (acumuladores[s.id] ?? 0) + (quantidade(data, s.id) ?? 0);
      row[s.id] = acumuladores[s.id]!;
    });
    acumGeral += totaisPorDia.find((t) => t.data === data)?.total ?? 0;
    row["__geral"] = acumGeral;
    return row;
  });

  const duracao = Math.max(1, diffDays(filtros.dataInicio, filtros.dataFim) + 1);
  const anteriorFim = addDays(filtros.dataInicio, -1);
  const anteriorInicio = addDays(anteriorFim, -(duracao - 1));

  const porServico = servicosVisiveis
    .map((servico) => {
      const regs = registrosFiltrados.filter((r) => r.servicoId === servico.id);
      const total = regs.reduce((a, r) => a + r.quantidade, 0);
      const dias = new Set(regs.map((r) => r.data)).size;
      const totalAnterior = registrosAtivos
        .filter(
          (r) =>
            r.servicoId === servico.id && r.data >= anteriorInicio && r.data <= anteriorFim,
        )
        .reduce((a, r) => a + r.quantidade, 0);
      return {
        servico,
        total,
        media: dias ? total / dias : 0,
        participacao: totalPeriodo ? (total / totalPeriodo) * 100 : 0,
        totalAnterior,
      };
    })
    .sort((a, b) => b.total - a.total);

  const porOrgao = [...new Set(servicosVisiveis.map((s) => s.orgao))]
    .map((orgao) => {
      const ids = new Set(servicosVisiveis.filter((s) => s.orgao === orgao).map((s) => s.id));
      const regs = registrosFiltrados.filter((r) => ids.has(r.servicoId));
      const total = regs.reduce((a, r) => a + r.quantidade, 0);
      const dias = new Set(regs.map((r) => r.data)).size;
      return {
        orgao,
        servicos: ids.size,
        total,
        media: dias ? total / dias : 0,
        participacao: totalPeriodo ? (total / totalPeriodo) * 100 : 0,
      };
    })
    .sort((a, b) => b.total - a.total);

  const ausenciaServico = datasComRegistro.some((d) =>
    servicosVisiveis.some((s) => quantidade(d, s.id) === null),
  );

  return {
    servicos: ordenados,
    servicosVisiveis,
    registrosAtivos,
    registrosFiltrados,
    datasComRegistro,
    datasNoPeriodo,
    datasSemLancamento,
    ultimaData,
    totalPeriodo,
    totalUltimoDia,
    totalAcumuladoGeral,
    mediaDiaria,
    totaisPorDia,
    serieDiariaPorServico,
    serieAcumulada,
    porServico,
    porOrgao,
    quantidade,
    temAusencia: datasSemLancamento.length > 0 || ausenciaServico,
  };
}

export function useDerived() {
  const state = useAppState();
  return useMemo(() => ({ state, d: computeDerived(state) }), [state]);
}
