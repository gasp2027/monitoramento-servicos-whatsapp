import { createFileRoute } from "@tanstack/react-router";
import { Fragment, useMemo, useState } from "react";
import { Painel } from "@/components/wa/Graficos";
import { CampoOrgao } from "@/components/wa/CampoOrgao";
import { noOrgao, rotuloOrgao } from "@/lib/wa/orgaos";
import { useAppState } from "@/lib/wa/store";
import { addDays, fmtData, fmtNum } from "@/lib/wa/calc";
import { DATA_INICIAL } from "@/lib/wa/types";

export const Route = createFileRoute("/registros-diarios")({
  head: () => ({
    meta: [
      { title: "Registros Diários — Serviços no WhatsApp" },
      {
        name: "description",
        content:
          "Consulta dos registros diários de execuções por serviço público disponibilizado no WhatsApp.",
      },
      { property: "og:title", content: "Registros Diários — Serviços no WhatsApp" },
      {
        property: "og:description",
        content: "Tabela de consulta das quantidades diárias de execuções por serviço.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RegistrosDiarios,
});

const ATALHOS = [
  { id: "recente", label: "Dia mais recente" },
  { id: "anterior", label: "Dia anterior" },
  { id: "7", label: "Últimos 7 dias" },
  { id: "30", label: "Últimos 30 dias" },
];

export function RegistrosDiarios() {
  const state = useAppState();

  const ativos = useMemo(() => state.registros.filter((r) => r.situacao === "ativo"), [state.registros]);
  const datas = useMemo(() => [...new Set(ativos.map((r) => r.data))].sort(), [ativos]);
  const ultima = datas[datas.length - 1] ?? DATA_INICIAL;

  const [filtros, setFiltrosLocal] = useState({
    atalho: "inicio",
    dataInicio: DATA_INICIAL,
    dataFim: "9999-12-31",
    orgao: "todos",
    servicoId: "todos",
  });
  const [draft, setDraft] = useState(filtros);

  const aplicarAtalho = (id: string) => {
    let inicio = DATA_INICIAL;
    let fim = ultima;
    if (id === "recente") inicio = fim = ultima;
    if (id === "anterior") {
      const anterior = datas[datas.length - 2] ?? ultima;
      inicio = fim = anterior;
    }
    if (id === "7") inicio = addDays(ultima, -6);
    if (id === "30") inicio = addDays(ultima, -29);
    if (inicio < DATA_INICIAL) inicio = DATA_INICIAL;
    const novo = { ...draft, atalho: id, dataInicio: inicio, dataFim: fim };
    setDraft(novo);
    setFiltrosLocal(novo);
  };

  const ordemServico = useMemo(() => {
    const m = new Map<string, number>();
    [...state.servicos].sort((a, b) => a.ordem - b.ordem).forEach((s, i) => m.set(s.id, i));
    return m;
  }, [state.servicos]);

  const orgaoPorServico = useMemo(
    () => new Map(state.servicos.map((s) => [s.id, s.orgao] as const)),
    [state.servicos],
  );

  const grupos = useMemo(() => {
    const filtrados = ativos.filter(
      (r) =>
        r.data >= filtros.dataInicio &&
        r.data <= filtros.dataFim &&
        (filtros.servicoId === "todos" || r.servicoId === filtros.servicoId) &&
        (filtros.orgao === "todos" ||
          (orgaoPorServico.get(r.servicoId) ?? "") === filtros.orgao),
    );
    const porData = new Map<string, typeof filtrados>();
    for (const r of filtrados) {
      const lista = porData.get(r.data) ?? [];
      lista.push(r);
      porData.set(r.data, lista);
    }
    return [...porData.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([data, lista]) => ({
        data,
        itens: [...lista].sort(
          (a, b) => (ordemServico.get(a.servicoId) ?? 99) - (ordemServico.get(b.servicoId) ?? 99),
        ),
        total: lista.reduce((acc, r) => acc + r.quantidade, 0),
      }));
  }, [ativos, filtros, ordemServico, orgaoPorServico]);

  const totalGeral = grupos.reduce((acc, g) => acc + g.total, 0);
  const campo = "w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground";

  return (
    <div>
      <section
        aria-label="Filtros"
        className="mb-6 rounded-2xl border border-border bg-card p-4 shadow-sm print:hidden"
      >
        <div className="mb-3 flex flex-wrap gap-2">
          {ATALHOS.map((a) => (
            <button
              key={a.id}
              aria-pressed={filtros.atalho === a.id}
              onClick={() => aplicarAtalho(a.id)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                filtros.atalho === a.id
                  ? "filtro-ativo"
                  : "bg-secondary text-secondary-foreground hover:bg-accent"
              }`}
            >
              {a.label}
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs text-muted-foreground" htmlFor="r-inicio">
              Data inicial
            </label>
            <input
              id="r-inicio"
              type="date"
              className={campo}
              min={DATA_INICIAL}
              value={draft.dataInicio}
              onChange={(e) => {
                const v = e.target.value;
                const novo = { ...draft, dataInicio: v, atalho: "custom" };
                setDraft(novo);
                if (v) setFiltrosLocal({ ...novo, dataFim: novo.dataFim === "9999-12-31" ? ultima : novo.dataFim });
              }}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground" htmlFor="r-fim">
              Data final
            </label>
            <input
              id="r-fim"
              type="date"
              className={campo}
              min={DATA_INICIAL}
              value={draft.dataFim === "9999-12-31" ? ultima : draft.dataFim}
              onChange={(e) => {
                const v = e.target.value;
                const novo = { ...draft, dataFim: v, atalho: "custom" };
                setDraft(novo);
                if (v) setFiltrosLocal(novo);
              }}
            />
          </div>
          <CampoOrgao
            id="r-orgao"
            className={campo}
            servicos={state.servicos}
            value={draft.orgao}
            onChange={(v) => {
              // Em cascata: trocar o órgão limpa o serviço escolhido se ele não for desse órgão
              const servicoOk =
                draft.servicoId === "todos" ||
                state.servicos.some((s) => s.id === draft.servicoId && noOrgao(s, v));
              const novo = { ...draft, orgao: v, servicoId: servicoOk ? draft.servicoId : "todos" };
              setDraft(novo);
              setFiltrosLocal({ ...novo, dataFim: novo.dataFim === "9999-12-31" ? ultima : novo.dataFim });
            }}
          />
          <div>
            <label className="mb-1 block text-xs text-muted-foreground" htmlFor="r-servico">
              Serviço
            </label>
            <select
              id="r-servico"
              className={campo}
              value={draft.servicoId}
              onChange={(e) => {
                const novo = { ...draft, servicoId: e.target.value };
                setDraft(novo);
                setFiltrosLocal({ ...novo, dataFim: novo.dataFim === "9999-12-31" ? ultima : novo.dataFim });
              }}
            >
              <option value="todos">Todos os serviços</option>
              {state.servicos
                .filter((s) => noOrgao(s, draft.orgao))
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nomeReduzido}
                  </option>
                ))}
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            onClick={() =>
              setFiltrosLocal({
                ...draft,
                dataFim: draft.dataFim === "9999-12-31" ? ultima : draft.dataFim,
              })
            }
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Aplicar filtros
          </button>
          <button
            onClick={() => {
              const limpo = {
                atalho: "inicio",
                dataInicio: DATA_INICIAL,
                dataFim: "9999-12-31",
                orgao: "todos",
                servicoId: "todos",
              };
              setDraft(limpo);
              setFiltrosLocal(limpo);
            }}
            className="rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:bg-accent"
          >
            Limpar filtros
          </button>
        </div>
      </section>

      <Painel
        titulo="Registros diários"
        descricao="Consulta dos quantitativos registrados por data e serviço. Página exclusivamente de consulta."
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                <th className="py-2 pr-3">Data</th>
                <th className="py-2 pr-3">Serviço</th>
                <th className="py-2 pr-3">Órgão</th>
                <th className="py-2 pr-3 text-right">Quantidade</th>
              </tr>
            </thead>
            <tbody>
              {grupos.map((g) => (
                <Fragment key={g.data}>
                  {g.itens.map((r, i) => (
                    <tr key={r.id} className="border-b border-border/60">
                      <td className="py-2 pr-3 whitespace-nowrap">{i === 0 ? fmtData(g.data) : ""}</td>
                      <td className="py-2 pr-3">
                        {state.servicos.find((s) => s.id === r.servicoId)?.nome ?? r.servicoId}
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {rotuloOrgao(orgaoPorServico.get(r.servicoId) ?? "")}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">{fmtNum(r.quantidade)}</td>
                    </tr>
                  ))}
                  <tr className="border-b-2 border-border bg-secondary/50 font-semibold">
                    <td className="py-2 pr-3 whitespace-nowrap">{fmtData(g.data)}</td>
                    <td className="py-2 pr-3 uppercase text-xs tracking-wide">Total do dia</td>
                    <td className="py-2 pr-3" />
                    <td className="py-2 pr-3 text-right tabular-nums">{fmtNum(g.total)}</td>
                  </tr>
                </Fragment>
              ))}
              {grupos.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-muted-foreground">
                    Nenhum registro encontrado para os filtros selecionados.
                  </td>
                </tr>
              )}
            </tbody>
            {grupos.length > 0 && (
              <tfoot>
                <tr className="font-semibold">
                  <td className="py-3 pr-3 uppercase text-xs tracking-wide" colSpan={3}>
                    Total do período
                  </td>
                  <td className="py-3 pr-3 text-right tabular-nums">{fmtNum(totalGeral)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </Painel>
    </div>
  );
}
