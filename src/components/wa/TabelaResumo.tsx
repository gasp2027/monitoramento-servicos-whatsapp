import { Fragment, useMemo, useState } from "react";
import { Painel } from "@/components/wa/Graficos";
import { IconeServico } from "@/components/wa/IconeServico";
import { SEP_QTD_PCT, fmtData, fmtNum, fmtPct } from "@/lib/wa/calc";
import { comentarioValidoParaAnalise, type Avaliacao } from "@/lib/wa/avaliacoes";
import { rotuloOrgao } from "@/lib/wa/orgaos";
import {
  agruparPorOrgao,
  agruparPorServico,
  resumir,
  somarAtendimentos,
  taxaAvaliacao,
  type Resumo,
  type ServicoLinha,
} from "@/lib/wa/agrupamento";
import type { Servico } from "@/lib/wa/types";

export interface Foco {
  data: string | null;
  servico: string | null;
}

const dec = (n: number | null, d = 2) =>
  n === null
    ? "–"
    : n.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });

const pct = (parte: number, total: number) =>
  total
    ? `${((parte / total) * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
    : "–";

/**
 * Tabela por serviço, com os dias de cada um. Na variante "notas" mostra quantidade e médias
 * das avaliações; na variante "comentarios", a quantidade de comentários e o sentimento.
 */
export function TabelaResumo({
  variante,
  lista,
  servicos,
  dias,
  dataInicio,
  dataFim,
  atendimentos,
  servicoFiltro,
  foco,
  onFoco,
}: {
  variante: "notas" | "comentarios";
  lista: Avaliacao[];
  servicos: Servico[];
  /** dias do período com atendimento ou avaliação */
  dias: string[];
  dataInicio?: string;
  dataFim: string;
  /** atendimentos por serviço (nome completo) e dia; habilita a coluna "% dos atendimentos" na variante "notas" */
  atendimentos?: Map<string, Map<string, number>>;
  /** nome completo do serviço filtrado, ou "todos" */
  servicoFiltro: string;
  foco?: Foco | null;
  onFoco?: (f: Foco | null) => void;
}) {
  const [abertos, setAbertos] = useState<Record<string, boolean>>({});

  const linhasServico: ServicoLinha[] = useMemo(
    () =>
      servicos.map((s) => ({
        nome: s.nome,
        ordem: s.ordem,
        inicio: s.inicioMonitoramento,
        ativo: s.situacao === "ativo",
      })),
    [servicos],
  );
  const somente = servicoFiltro === "todos" ? undefined : servicoFiltro;

  const porServico = useMemo(
    () => agruparPorServico(lista, linhasServico, comentarioValidoParaAnalise, dataFim, somente),
    [lista, linhasServico, dataFim, somente],
  );
  const totalPeriodo = useMemo(() => resumir(lista, comentarioValidoParaAnalise), [lista]);

  const idDe = useMemo(() => new Map(servicos.map((s) => [s.nome, s.id] as const)), [servicos]);
  const rotulo = (n: string) => (
    <span className="inline-flex items-center gap-2 align-middle">
      {idDe.get(n) && <IconeServico servicoId={idDe.get(n)!} />}
      {n}
    </span>
  );
  const orgaoDe = useMemo(() => new Map(servicos.map((s) => [s.nome, s.orgao] as const)), [servicos]);
  const Orgao = ({ servico }: { servico: string }) =>
    orgaoDe.get(servico) ? (
      <span className="ml-2 rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {rotuloOrgao(orgaoDe.get(servico)!)}
      </span>
    ) : null;

  // Taxa de avaliação: avaliações ÷ atendimentos do mesmo serviço e período
  const temTaxa = variante === "notas" && !!atendimentos && !!dataInicio;
  const atendDia = (servico: string, data: string) => atendimentos?.get(servico)?.get(data) ?? 0;
  const atendServico = (servico: string) =>
    atendimentos && dataInicio ? somarAtendimentos(atendimentos, dataInicio, dataFim, servico) : 0;
  const atendTotal =
    atendimentos && dataInicio
      ? somarAtendimentos(atendimentos, dataInicio, dataFim, somente ?? servicos.map((s) => s.nome))
      : 0;

  const colunas =
    variante === "notas"
      ? [
          "Avaliações",
          "Nota média do canal",
          "Nota média do serviço",
          ...(temTaxa ? ["% dos atendimentos"] : []),
        ]
      : ["Comentários", "Positivos", "Neutros", "Negativos"];
  const nCol = colunas.length;

  const celulas = (r: Resumo | null, atend = 0) => {
    if (variante === "notas") {
      const base =
        r === null ? ["–", "–", "–"] : [fmtNum(r.n), dec(r.notaCanal), dec(r.notaServico)];
      if (!temTaxa) return base;
      const t = r === null ? null : taxaAvaliacao(r.n, atend);
      return [...base, t === null ? "–" : fmtPct(t)];
    }
    if (r === null || r.comentarios === 0) return [r === null ? "–" : "0", "–", "–", "–"];
    return [
      fmtNum(r.comentarios),
      `${fmtNum(r.positivos)}${SEP_QTD_PCT}(${pct(r.positivos, r.classificados)})`,
      `${fmtNum(r.neutros)}${SEP_QTD_PCT}(${pct(r.neutros, r.classificados)})`,
      `${fmtNum(r.negativos)}${SEP_QTD_PCT}(${pct(r.negativos, r.classificados)})`,
    ];
  };

  const focoIgual = (f: Foco) => !!foco && foco.data === f.data && foco.servico === f.servico;
  const clicavel = variante === "comentarios" && !!onFoco;
  const props = (f: Foco, r: Resumo | null) =>
    clicavel && r && r.comentarios > 0
      ? {
          onClick: () => onFoco!(focoIgual(f) ? null : f),
          onKeyDown: (e: React.KeyboardEvent) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onFoco!(focoIgual(f) ? null : f);
            }
          },
          tabIndex: 0,
          className: "cursor-pointer hover:bg-accent/60",
        }
      : { className: "" };
  const marca = (f: Foco) => (clicavel && focoIgual(f) ? "bg-accent" : "");

  const Num = ({ r, atend }: { r: Resumo | null; atend?: number }) => (
    <>
      {celulas(r, atend).map((c, i) => (
        <td key={i} className="py-2 pr-3 text-right tabular-nums whitespace-nowrap">
          {c}
        </td>
      ))}
    </>
  );

  const titulo =
    variante === "notas" ? "Avaliações por período e serviço" : "Comentários por período e serviço";
  const descricao =
    variante === "notas"
      ? "Quantidade de avaliações, nota média do canal e da execução do serviço e a taxa de avaliação (avaliações ÷ atendimentos do mesmo serviço e período). Serviço sem avaliação aparece com “–”."
      : "Quantidade de comentários e sentimento por serviço. Clique numa linha para filtrar a lista abaixo.";

  return (
    <Painel titulo={titulo} descricao={descricao}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
              <th className="py-2 pr-3">Serviço</th>
              <th className="py-2 pr-3">Data</th>
              {colunas.map((c) => (
                <th key={c} className="py-2 pr-3 text-right">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {porServico.map((g) => {
              // Serviço com um único dia no período: o total e o dia seriam iguais, então vira uma linha só
              if (g.dias.length === 1) {
                const d = g.dias[0]!;
                const fd = { data: d.data, servico: g.servico };
                const pd = props(fd, d.resumo);
                return (
                  <tr
                    key={g.servico}
                    {...pd}
                    className={`border-b border-border/60 ${pd.className} ${marca(fd)}`}
                  >
                    <td className="py-2 pr-3 font-semibold">
                      {rotulo(g.servico)}
                      <Orgao servico={g.servico} />
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap">{fmtData(d.data)}</td>
                    <Num r={d.resumo} atend={atendDia(g.servico, d.data)} />
                  </tr>
                );
              }
              const aberto = abertos[g.servico] ?? dias.length <= 14;
              const f = { data: null, servico: g.servico };
              const p = props(f, g.total);
              return (
                <Fragment key={g.servico}>
                  <tr
                    {...p}
                    className={`border-b border-border bg-secondary/50 font-semibold ${p.className} ${marca(f)}`}
                  >
                    <td className="py-2 pr-3">
                      {g.dias.length > 0 && (
                        <button
                          type="button"
                          className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded border border-border text-xs print:hidden"
                          aria-expanded={aberto}
                          aria-label={`${aberto ? "Recolher" : "Expandir"} ${g.servico}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setAbertos({ ...abertos, [g.servico]: !aberto });
                          }}
                        >
                          {aberto ? "−" : "+"}
                        </button>
                      )}
                      {rotulo(g.servico)}
                      <Orgao servico={g.servico} />
                    </td>
                    <td className="py-2 pr-3 text-xs uppercase tracking-wide">
                      {g.total.n ? "Total do serviço" : "Sem avaliações no período"}
                    </td>
                    <Num r={g.total.n ? g.total : null} atend={atendServico(g.servico)} />
                  </tr>
                  {aberto &&
                    g.dias.map((d) => {
                      const fd = { data: d.data, servico: g.servico };
                      const pd = props(fd, d.resumo);
                      return (
                        <tr
                          key={d.data}
                          {...pd}
                          className={`border-b border-border/60 ${pd.className} ${marca(fd)}`}
                        >
                          <td className="py-2 pr-3" />
                          <td className="py-2 pr-3 whitespace-nowrap">{fmtData(d.data)}</td>
                          <Num r={d.resumo} atend={atendDia(g.servico, d.data)} />
                        </tr>
                      );
                    })}
                </Fragment>
              );
            })}

            {porServico.length === 0 && (
              <tr>
                <td colSpan={2 + nCol} className="py-6 text-center text-muted-foreground">
                  Nenhum registro encontrado para os filtros selecionados.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr className="font-semibold">
              <td className="py-3 pr-3 text-xs uppercase tracking-wide" colSpan={2}>
                Total do período
              </td>
              <Num r={totalPeriodo} atend={atendTotal} />
            </tr>
          </tfoot>
        </table>
      </div>
    </Painel>
  );
}

/**
 * Resumo por órgão: quantidade e médias das avaliações (variante "notas", com a taxa de avaliação quando há
 * atendimentos) ou comentários e sentimento (variante "comentarios").
 */
export function TabelaOrgaos({
  variante,
  lista,
  servicos,
  dataInicio,
  dataFim,
  atendimentos,
}: {
  variante: "notas" | "comentarios";
  lista: Avaliacao[];
  servicos: Servico[];
  dataInicio?: string;
  dataFim: string;
  atendimentos?: Map<string, Map<string, number>>;
}) {
  const orgaoPorServico = useMemo(() => new Map(servicos.map((s) => [s.nome, s.orgao] as const)), [servicos]);
  const linhas = useMemo(
    () => agruparPorOrgao(lista, orgaoPorServico, comentarioValidoParaAnalise),
    [lista, orgaoPorServico],
  );
  if (linhas.length < 2) return null;

  const temTaxa = variante === "notas" && !!atendimentos && !!dataInicio;
  const atendOrgao = (orgao: string) =>
    atendimentos && dataInicio
      ? somarAtendimentos(
          atendimentos,
          dataInicio,
          dataFim,
          servicos.filter((s) => s.orgao === orgao).map((s) => s.nome),
        )
      : 0;
  const colunas =
    variante === "notas"
      ? ["Avaliações", "Nota média do canal", "Nota média do serviço", ...(temTaxa ? ["% dos atendimentos"] : [])]
      : ["Comentários", "Positivos", "Neutros", "Negativos"];

  const celulas = (r: Resumo, orgao: string) => {
    if (variante === "notas") {
      const base = [fmtNum(r.n), dec(r.notaCanal), dec(r.notaServico)];
      if (!temTaxa) return base;
      const t = orgao ? taxaAvaliacao(r.n, atendOrgao(orgao)) : null;
      return [...base, t === null ? "–" : fmtPct(t)];
    }
    if (r.comentarios === 0) return ["0", "–", "–", "–"];
    return [
      fmtNum(r.comentarios),
      `${fmtNum(r.positivos)}${SEP_QTD_PCT}(${pct(r.positivos, r.classificados)})`,
      `${fmtNum(r.neutros)}${SEP_QTD_PCT}(${pct(r.neutros, r.classificados)})`,
      `${fmtNum(r.negativos)}${SEP_QTD_PCT}(${pct(r.negativos, r.classificados)})`,
    ];
  };

  return (
    <Painel
      titulo={variante === "notas" ? "Avaliações por órgão" : "Comentários por órgão"}
      descricao="Soma dos serviços de cada órgão no período e nos filtros escolhidos."
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
              <th className="py-2 pr-3">Órgão</th>
              {colunas.map((c) => (
                <th key={c} className="py-2 pr-3 text-right">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={l.orgao || "sem-orgao"} className="border-b border-border/60">
                <td className="py-2 pr-3 font-semibold">{l.orgao || "Sem órgão"}</td>
                {celulas(l.total, l.orgao).map((c, i) => (
                  <td key={i} className="py-2 pr-3 text-right tabular-nums whitespace-nowrap">
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Painel>
  );
}
