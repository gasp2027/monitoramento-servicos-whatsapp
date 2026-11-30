import { useEffect, useState } from "react";
import { setFiltros, useAppState } from "@/lib/wa/store";
import { CampoOrgao } from "@/components/wa/CampoOrgao";
import { noOrgao, rotuloOrgao } from "@/lib/wa/orgaos";
import { addDays, computeDerived } from "@/lib/wa/calc";
import { DATA_INICIAL, type Filtros } from "@/lib/wa/types";

const ATALHOS = [
  { id: "recente", label: "Dia mais recente" },
  { id: "anterior", label: "Dia anterior" },
  { id: "7", label: "Últimos 7 dias" },
  { id: "30", label: "Últimos 30 dias" },
];

export function FiltrosBar() {
  const state = useAppState();
  const [draft, setDraft] = useState<Filtros>(state.filtros);

  useEffect(() => setDraft(state.filtros), [state.filtros]);

  const derived = computeDerived(state);
  const ultima = derived.ultimaData ?? DATA_INICIAL;

  const aplicarAtalho = (id: string) => {
    if (id === "custom") {
      setDraft((p) => ({ ...p, atalho: id }));
      return;
    }
    let inicio = DATA_INICIAL;
    let fim = ultima;
    if (id === "recente") inicio = fim = ultima;
    if (id === "anterior") {
      const datas = [...new Set(state.registros.map((r) => r.data))].sort();
      const anterior = datas[datas.length - 2] ?? ultima;
      inicio = fim = anterior;
    }
    if (id === "7") inicio = addDays(ultima, -6);
    if (id === "30") inicio = addDays(ultima, -29);
    if (inicio < DATA_INICIAL) inicio = DATA_INICIAL;
    setFiltros({ atalho: id, dataInicio: inicio, dataFim: fim, orgao: draft.orgao, servicoId: draft.servicoId });
  };


  const campo =
    "w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground";

  return (
    <section
      aria-label="Filtros"
      className="mb-6 rounded-2xl border border-border bg-card p-4 shadow-sm print:hidden"
    >
      <div className="mb-3 flex flex-wrap gap-2">
        {ATALHOS.map((a) => (
          <button
            key={a.id}
            aria-pressed={state.filtros.atalho === a.id}
            onClick={() => aplicarAtalho(a.id)}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
              state.filtros.atalho === a.id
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
          <label className="mb-1 block text-xs text-muted-foreground" htmlFor="f-inicio">
            Data inicial
          </label>
          <input
            id="f-inicio"
            type="date"
            className={campo}
            value={draft.dataInicio}
            min={DATA_INICIAL}
            onChange={(e) => {
              const v = e.target.value;
              setDraft({ ...draft, dataInicio: v, atalho: "custom" });
              if (v) setFiltros({ dataInicio: v, atalho: "custom" });
            }}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground" htmlFor="f-fim">
            Data final
          </label>
          <input
            id="f-fim"
            type="date"
            className={campo}
            value={draft.dataFim}
            min={DATA_INICIAL}
            onChange={(e) => {
              const v = e.target.value;
              setDraft({ ...draft, dataFim: v, atalho: "custom" });
              if (v) setFiltros({ dataFim: v, atalho: "custom" });
            }}
          />
        </div>
        <CampoOrgao
          id="f-orgao"
          className={campo}
          servicos={state.servicos}
          value={draft.orgao}
          onChange={(v) => {
            // Em cascata: trocar o órgão limpa o serviço escolhido se ele não for desse órgão
            const servicoOk =
              draft.servicoId === "todos" ||
              state.servicos.some((s) => s.id === draft.servicoId && noOrgao(s, v));
            const novo = { orgao: v, servicoId: servicoOk ? draft.servicoId : "todos" };
            setDraft({ ...draft, ...novo });
            setFiltros(novo);
          }}
        />
        <div>
          <label className="mb-1 block text-xs text-muted-foreground" htmlFor="f-servico">
            Serviço
          </label>
          <select
            id="f-servico"
            className={campo}
            value={draft.servicoId}
            onChange={(e) => {
              const v = e.target.value;
              setDraft({ ...draft, servicoId: v });
              setFiltros({ servicoId: v });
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
          onClick={() => setFiltros(draft)}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          Aplicar filtros
        </button>
        <button
          onClick={() =>
            setFiltros({
              atalho: "inicio",
              dataInicio: DATA_INICIAL,
              dataFim: ultima,
              orgao: "todos",
              servicoId: "todos",
              situacaoServico: "todas",
              origem: "todas",
            })
          }
          className="rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:bg-accent"
        >
          Limpar filtros
        </button>
      </div>
    </section>
  );
}

export function resumoFiltros(f: Filtros, nomeServico: string) {
  const orgao = f.orgao === "todos" ? "" : ` • Órgão: ${rotuloOrgao(f.orgao)}`;
  return `Período de ${f.dataInicio.split("-").reverse().join("/")} a ${f.dataFim
    .split("-")
    .reverse()
    .join("/")}${orgao} • Serviço: ${nomeServico}`;
}
