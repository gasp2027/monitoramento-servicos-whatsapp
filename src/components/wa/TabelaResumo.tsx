import { Fragment, useMemo, useState } from "react";
import { Painel } from "@/components/wa/Graficos";
import { fmtData, fmtNum } from "@/lib/wa/calc";
import { comentarioValidoParaAnalise, type Avaliacao } from "@/lib/wa/avaliacoes";
import {
  agruparPorDia,
  agruparPorServico,
  resumir,
  type Resumo,
  type ServicoLinha,
} from "@/lib/wa/agrupamento";
import type { Servico } from "@/lib/wa/types";

export interface Foco {
  data: string | null;
  servico: string | null;
}

type Agrupar = "dia" | "servico";

const dec = (n: number | null, d = 2) =>
  n === null ? "–" : n.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });

const pct = (parte: number, total: number) =>
  total ? `${((parte / total) * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%` : "–";

/**
 * Tabela por dia e serviço (padrão) ou por serviço e dia. Na variante "notas" mostra quantidade e médias
 * das avaliações; na variante "comentarios", a quantidade de comentários e o sentimento.
 */
export function TabelaResumo({
  variante,
  lista,
  servicos,
  dias,
  dataFim,
  servicoFiltro,
  foco,
  onFoco,
}: {
  variante: "notas" | "comentarios";
  lista: Avaliacao[];
  servicos: Servico[];
  /** dias do período com atendimento ou avaliação */
  dias: string[];
  dataFim: string;
  /** nome completo do serviço filtrado, ou "todos" */
  servicoFiltro: string;
  foco?: Foco | null;
  onFoco?: (f: Foco | null) => void;
}) {
  const [agrupar, setAgrupar] = useState<Agrupar>("dia");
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

  const porDia = useMemo(
    () => agruparPorDia(lista, linhasServico, dias, comentarioValidoParaAnalise, somente),
    [lista, linhasServico, dias, somente],
  );
  const porServico = useMemo(
    () => agruparPorServico(lista, linhasServico, comentarioValidoParaAnalise, dataFim, somente),
    [lista, linhasServico, dataFim, somente],
  );
  const totalPeriodo = useMemo(() => resumir(lista, comentarioValidoParaAnalise), [lista]);

  const rotulo = (n: string) => n;

  const colunas =
    variante === "notas"
      ? ["Avaliações", "Nota média do canal", "Nota média do serviço"]
      : ["Comentários", "Positivos", "Neutros", "Negativos"];
  const nCol = colunas.length;

  const celulas = (r: Resumo | null) => {
    if (variante === "notas") {
      return r === null
        ? ["–", "–", "–"]
        : [fmtNum(r.n), dec(r.notaCanal), dec(r.notaServico)];
    }
    if (r === null || r.comentarios === 0) return [r === null ? "–" : "0", "–", "–", "–"];
    return [
      fmtNum(r.comentarios),
      `${fmtNum(r.positivos)} · ${pct(r.positivos, r.classificados)}`,
      `${fmtNum(r.neutros)} · ${pct(r.neutros, r.classificados)}`,
      `${fmtNum(r.negativos)} · ${pct(r.negativos, r.classificados)}`,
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

  const Num = ({ r }: { r: Resumo | null }) => (
    <>
      {celulas(r).map((c, i) => (
        <td key={i} className="py-2 pr-3 text-right tabular-nums whitespace-nowrap">
          {c}
        </td>
      ))}
    </>
  );

  const botao = (id: Agrupar, texto: string) => (
    <button
      type="button"
      aria-pressed={agrupar === id}
      onClick={() => setAgrupar(id)}
      className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
        agrupar === id ? "filtro-ativo" : "bg-secondary text-secondary-foreground hover:bg-accent"
      }`}
    >
      {texto}
    </button>
  );

  const titulo = variante === "notas" ? "Avaliações por período e serviço" : "Comentários por período e serviço";
  const descricao =
    variante === "notas"
      ? "Quantidade de avaliações e nota média do canal e da execução do serviço. Serviço sem avaliação aparece com “–”."
      : "Quantidade de comentários e sentimento por dia e serviço. Clique numa linha para filtrar a lista abaixo.";

  return (
    <Painel titulo={titulo} descricao={descricao}>
      <div className="mb-3 flex flex-wrap items-center gap-2 print:hidden">
        <span className="text-xs text-muted-foreground">Agrupar por</span>
        {botao("dia", "Dia")}
        {botao("servico", "Serviço")}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
              <th className="py-2 pr-3">{agrupar === "dia" ? "Data" : "Serviço"}</th>
              <th className="py-2 pr-3">{agrupar === "dia" ? "Serviço" : "Data"}</th>
              {colunas.map((c) => (
                <th key={c} className="py-2 pr-3 text-right">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {agrupar === "dia" &&
              porDia.map((g) => (
                <Fragment key={g.data}>
                  {g.linhas.map((l, i) => {
                    const f = { data: g.data, servico: l.servico };
                    const p = props(f, l.resumo);
                    return (
                      <tr key={l.servico} {...p} className={`border-b border-border/60 ${p.className} ${marca(f)}`}>
                        <td className="py-2 pr-3 whitespace-nowrap">{i === 0 ? fmtData(g.data) : ""}</td>
                        <td className="py-2 pr-3">{rotulo(l.servico)}</td>
                        <Num r={l.resumo} />
                      </tr>
                    );
                  })}
                  {(() => {
                    const f = { data: g.data, servico: null };
                    const p = props(f, g.total);
                    return (
                      <tr {...p} className={`border-b-2 border-border bg-secondary/50 font-semibold ${p.className} ${marca(f)}`}>
                        <td className="py-2 pr-3 whitespace-nowrap">{fmtData(g.data)}</td>
                        <td className="py-2 pr-3 text-xs uppercase tracking-wide">Total do dia</td>
                        <Num r={g.total} />
                      </tr>
                    );
                  })()}
                </Fragment>
              ))}

            {agrupar === "servico" &&
              porServico.map((g) => {
                const aberto = abertos[g.servico] ?? dias.length <= 14;
                const f = { data: null, servico: g.servico };
                const p = props(f, g.total);
                return (
                  <Fragment key={g.servico}>
                    <tr {...p} className={`border-b border-border bg-secondary/50 font-semibold ${p.className} ${marca(f)}`}>
                      <td className="py-2 pr-3">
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
                        {rotulo(g.servico)}
                      </td>
                      <td className="py-2 pr-3 text-xs uppercase tracking-wide">
                        {g.total.n ? "Total do serviço" : "Sem avaliações no período"}
                      </td>
                      <Num r={g.total.n ? g.total : null} />
                    </tr>
                    {aberto &&
                      g.dias.map((d) => {
                        const fd = { data: d.data, servico: g.servico };
                        const pd = props(fd, d.resumo);
                        return (
                          <tr key={d.data} {...pd} className={`border-b border-border/60 ${pd.className} ${marca(fd)}`}>
                            <td className="py-2 pr-3" />
                            <td className="py-2 pr-3 whitespace-nowrap">{fmtData(d.data)}</td>
                            <Num r={d.resumo} />
                          </tr>
                        );
                      })}
                  </Fragment>
                );
              })}

            {(agrupar === "dia" ? porDia.length === 0 : porServico.length === 0) && (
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
              <Num r={totalPeriodo} />
            </tr>
          </tfoot>
        </table>
      </div>
    </Painel>
  );
}
