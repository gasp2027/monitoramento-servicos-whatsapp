import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays, CarFront, ChevronDown, ChevronUp, GraduationCap, Headphones, School, IdCard, Leaf } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { exportarHtml } from "@/lib/wa/exportar-html";
import * as XLSX from "xlsx";
import { FiltrosBar, resumoFiltros } from "@/components/wa/FiltrosBar";
import { GraficoEvolucaoDiaria, GraficoRanking, GraficoRankingOrgaos, Painel } from "@/components/wa/Graficos";
import { rotuloOrgao } from "@/lib/wa/orgaos";
import { Button } from "@/components/ui/button";
import { setFiltros } from "@/lib/wa/store";
import { fmtData, fmtDataCurta, fmtNum, fmtPct, useDerived, type Derived } from "@/lib/wa/calc";
import { periodoPadraoMonitoramento } from "@/lib/wa/periodo-monitoramento";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Monitoramento — Serviços no WhatsApp" },
      {
        name: "description",
        content:
          "Acompanhamento diário das execuções dos serviços públicos disponibilizados pelo WhatsApp.",
      },
      { property: "og:title", content: "Monitoramento — Serviços no WhatsApp" },
      { property: "og:description", content: "Indicadores, gráficos e tabelas das execuções dos serviços no WhatsApp." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Monitoramento,
});

const num = (n: number, dec = 0) =>
  n.toLocaleString("pt-BR", { minimumFractionDigits: dec, maximumFractionDigits: dec });

const LIMITE_INICIAL_CARDS = 16;
const ICONES_SERVICO = [IdCard, Headphones, CarFront, Leaf, GraduationCap, School] as const;
const CORES_SERVICO = [
  "bg-service-1-soft text-service-1 group-hover:border-service-1",
  "bg-service-2-soft text-service-2 group-hover:border-service-2",
  "bg-service-3-soft text-service-3 group-hover:border-service-3",
  "bg-service-4-soft text-service-4 group-hover:border-service-4",
  "bg-service-5-soft text-service-5 group-hover:border-service-5",
  "bg-service-6-soft text-service-6 group-hover:border-service-6",
] as const;

function AtendimentosDiarios({ d, inicio, fim }: { d: Derived; inicio: string; fim: string }) {
  const [expandido, setExpandido] = useState(false);
  const ordenados = [...d.serieDiariaPorServico];
  const dias = expandido ? ordenados : ordenados.slice(0, LIMITE_INICIAL_CARDS);
  const temMais = d.serieDiariaPorServico.length > LIMITE_INICIAL_CARDS;

  useEffect(() => {
    setExpandido(false);
  }, [inicio, fim, d.servicosVisiveis]);

  return (
    <Painel
      titulo="Atendimentos diários por serviço"
      descricao="Distribuição diária das execuções dos serviços disponibilizados pelo WhatsApp no período selecionado."
    >
      <div className="mb-4 flex items-center gap-2 text-xs text-muted-foreground">
        <CalendarDays className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <span>
          Período exibido: <strong className="font-medium text-foreground">{fmtData(inicio)} a {fmtData(fim)}</strong>
        </span>
      </div>

      {dias.length ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {dias.map((dia) => {
            const data = String(dia["data"]);
            return (
              <article key={data} className="group overflow-hidden rounded-lg border border-border bg-background shadow-sm transition-colors">
                <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-border bg-secondary px-2.5 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <CalendarDays className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <h3 className="font-semibold tabular-nums text-foreground">{fmtDataCurta(data)}</h3>
                  </div>
                  {d.servicosVisiveis.length > 1 && (
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      Total <strong className="font-semibold text-foreground">{fmtNum(Number(dia["__total"] ?? 0))}</strong>
                    </span>
                  )}
                </header>
                <dl className="space-y-1 p-2.5">
                  {d.servicosVisiveis.filter((servico) => String(dia.data ?? "") >= servico.inicioMonitoramento || dia[servico.id] != null).map((servico) => {
                    const indice = d.servicos.findIndex((item) => item.id === servico.id);
                    const Icone = ICONES_SERVICO[indice] ?? IdCard;
                    const valor = dia[servico.id];
                    return (
                      <div key={servico.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-[11px]">
                        <dt className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
                          <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-transparent transition-colors ${CORES_SERVICO[indice] ?? CORES_SERVICO[0]}`}>
                            <Icone className="h-3 w-3" aria-hidden="true" />
                          </span>
                          <span className="truncate" title={servico.nome}>{servico.nomeReduzido}</span>
                        </dt>
                        <dd className="font-semibold tabular-nums text-foreground">
                          {valor === null || valor === undefined ? "–" : fmtNum(Number(valor))}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </article>
            );
          })}
        </div>
      ) : (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Não há lançamentos no período selecionado.
        </p>
      )}

      {temMais && (
        <div className="mt-4 flex justify-center print:hidden">
          <Button variant="outline" size="sm" onClick={() => setExpandido((valor) => !valor)}>
            {expandido ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
            {expandido
              ? "Mostrar menos"
              : `Ver mais ${d.serieDiariaPorServico.length - LIMITE_INICIAL_CARDS} dias`}
          </Button>
        </div>
      )}
    </Painel>
  );
}

export function Monitoramento() {
  const { state, d } = useDerived();
  const [emitidoEm, setEmitidoEm] = useState("");
  useEffect(() => setEmitidoEm(new Date().toLocaleString("pt-BR")), []);
  const nomeServico =
    state.filtros.servicoId === "todos"
      ? "Todos os serviços"
      : (state.servicos.find((s) => s.id === state.filtros.servicoId)?.nome ?? "—");

  // Ao abrir a página, aplica o acumulado até o dia mais recente carregado.
  const padraoAplicado = useRef(false);
  useEffect(() => {
    if (padraoAplicado.current) return;
    if (!d.ultimaData) return;
    padraoAplicado.current = true;
    setFiltros(periodoPadraoMonitoramento(d.ultimaData));
  }, [d.ultimaData]);

  // Normaliza apenas o período padrão (Desde o início); nunca sobrescreve a seleção do usuário.
  useEffect(() => {
    const periodo = periodoPadraoMonitoramento(d.ultimaData);
    if (state.filtros.atalho === "inicio" && state.filtros.dataFim !== periodo.dataFim) {
      setFiltros(periodo);
    }
  }, [d.ultimaData, state.filtros.atalho, state.filtros.dataFim]);


  const servicos = d.servicosVisiveis;

  const totaisServico = servicos.map((s) =>
    d.datasComRegistro.reduce((acc, data) => acc + (d.quantidade(data, s.id) ?? 0), 0),
  );

  // Com um único dia no filtro, a média diária seria igual ao total: a coluna e o indicador saem
  const umDia = state.filtros.dataInicio === state.filtros.dataFim;

  function exportarExcel() {
    const wb = XLSX.utils.book_new();

    const cab = ["Data", ...servicos.map((s) => s.nomeReduzido), "Total do dia"];
    const linhas = d.datasComRegistro.map((data) => [
      fmtData(data),
      ...servicos.map((s) => d.quantidade(data, s.id) ?? "–"),
      d.totaisPorDia.find((t) => t.data === data)?.total ?? 0,
    ]);
    linhas.push(["TOTAL DO PERÍODO", ...totaisServico, d.totalPeriodo]);
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([cab, ...linhas]),
      "Detalhamento diário",
    );

    const cab2 = ["Serviço", "Órgão", "Total no período", ...(umDia ? [] : ["Média diária"]), "Participação (%)"];
    const linhas2 = d.porServico.map((p) => [
      p.servico.nome,
      rotuloOrgao(p.servico.orgao),
      p.total,
      ...(umDia ? [] : [Number(p.media.toFixed(2))]),
      Number(p.participacao.toFixed(1)),
    ]);
    linhas2.push([
      "TOTAL GERAL",
      "",
      d.totalPeriodo,
      ...(umDia ? [] : [Number(d.mediaDiaria.toFixed(2))]),
      d.totalPeriodo ? 100 : 0,
    ]);
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([cab2, ...linhas2]),
      "Consolidado por serviço",
    );

    if (d.porOrgao.length > 1) {
      const cab3 = ["Órgão", "Serviços", "Total no período", ...(umDia ? [] : ["Média diária"]), "Participação (%)"];
      const linhas3 = d.porOrgao.map((p) => [
        p.orgao || "Sem órgão",
        p.servicos,
        p.total,
        ...(umDia ? [] : [Number(p.media.toFixed(2))]),
        Number(p.participacao.toFixed(1)),
      ]);
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([cab3, ...linhas3]), "Consolidado por órgão");
    }

    XLSX.writeFile(wb, `monitoramento-servicos-whatsapp-${state.filtros.dataInicio}-a-${state.filtros.dataFim}.xlsx`);
  }

  return (
    <div>
      <div className="print:hidden">
        <FiltrosBar />
        <div className="mb-6 flex flex-wrap gap-2">
          <button
            onClick={() => window.print()}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            Imprimir / salvar em PDF
          </button>
          <button
            onClick={exportarExcel}
            className="rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:bg-accent"
          >
            Exportar para Excel
          </button>
          <button
            onClick={() => exportarHtml(`monitoramento-servicos-whatsapp-${state.filtros.dataInicio}-a-${state.filtros.dataFim}.html`, "Monitoramento das execuções")}
            className="rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:bg-accent"
          >
            Exportar em HTML
          </button>
        </div>
      </div>

      <Painel titulo="Monitoramento das execuções">
        <p className="text-sm text-muted-foreground">{resumoFiltros(state.filtros, nomeServico)}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Emitido em {emitidoEm}.
        </p>
        <dl className={`mt-4 grid gap-3 text-sm sm:grid-cols-2 ${umDia ? "lg:grid-cols-4" : "lg:grid-cols-5"}`}>
          <div><dt className="text-xs text-muted-foreground">Total de execuções no período</dt><dd className="text-xl font-semibold tabular-nums">{fmtNum(d.totalPeriodo)}</dd></div>
          {!umDia && (
            <div><dt className="text-xs text-muted-foreground">Média diária</dt><dd className="text-xl font-semibold tabular-nums">{num(d.mediaDiaria, 2)}</dd></div>
          )}
          <div><dt className="text-xs text-muted-foreground">Dias com registro</dt><dd className="text-xl font-semibold tabular-nums">{fmtNum(d.datasComRegistro.length)}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Primeiro dia do período</dt><dd className="text-xl font-semibold">{fmtData(state.filtros.dataInicio)}</dd></div>
          <div><dt className="text-xs text-muted-foreground">Último dia com registro</dt><dd className="text-xl font-semibold">{d.datasComRegistro.length ? fmtData(d.datasComRegistro[d.datasComRegistro.length - 1]!) : "—"}</dd></div>
        </dl>
      </Painel>

      <GraficoEvolucaoDiaria d={d} />
      <AtendimentosDiarios d={d} inicio={state.filtros.dataInicio} fim={state.filtros.dataFim} />
      <GraficoRanking d={d} />
      {d.porOrgao.length > 1 && <GraficoRankingOrgaos d={d} />}

      {d.porOrgao.length > 1 && (
        <Painel titulo="Consolidado por órgão">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                  <th className="py-2 pr-4">Órgão</th>
                  <th className="py-2 pr-4 text-right">Serviços</th>
                  <th className="py-2 pr-4 text-right">Total no período</th>
                  {!umDia && <th className="py-2 pr-4 text-right">Média diária</th>}
                  <th className="py-2 pr-4 text-right">Participação</th>
                </tr>
              </thead>
              <tbody>
                {d.porOrgao.map((p) => (
                  <tr key={p.orgao} className="border-b border-border/60">
                    <td className="py-2.5 pr-4">{p.orgao || "Sem órgão"}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">{fmtNum(p.servicos)}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">{fmtNum(p.total)}</td>
                    {!umDia && <td className="py-2.5 pr-4 text-right tabular-nums">{num(p.media, 2)}</td>}
                    <td className="py-2.5 pr-4 text-right tabular-nums">{fmtPct(p.participacao)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Painel>
      )}

      <Painel titulo="Consolidado por serviço">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                <th className="py-2 pr-4">Serviço</th>
                <th className="py-2 pr-4">Órgão</th>
                <th className="py-2 pr-4 text-right">Total no período</th>
                {!umDia && <th className="py-2 pr-4 text-right">Média diária</th>}
                <th className="py-2 pr-4 text-right">Participação</th>
              </tr>
            </thead>
            <tbody>
              {d.porServico.map((p) => (
                <tr key={p.servico.id} className="border-b border-border/60">
                  <td className="py-2.5 pr-4">{p.servico.nome}</td>
                  <td className="py-2.5 pr-4 whitespace-nowrap">{rotuloOrgao(p.servico.orgao)}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">{fmtNum(p.total)}</td>
                  {!umDia && <td className="py-2.5 pr-4 text-right tabular-nums">{num(p.media, 2)}</td>}
                  <td className="py-2.5 pr-4 text-right tabular-nums">{fmtPct(p.participacao)}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-border bg-secondary font-semibold">
                <td className="py-2.5 pr-4">TOTAL GERAL</td>
                <td className="py-2.5 pr-4" />
                <td className="py-2.5 pr-4 text-right tabular-nums">{fmtNum(d.totalPeriodo)}</td>
                {!umDia && <td className="py-2.5 pr-4 text-right tabular-nums">{num(d.mediaDiaria, 2)}</td>}
                <td className="py-2.5 pr-4 text-right tabular-nums">
                  {d.totalPeriodo ? fmtPct(100) : "—"}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </Painel>
    </div>
  );
}
