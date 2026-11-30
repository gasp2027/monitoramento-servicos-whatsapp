import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import * as XLSX from "xlsx";
import { exportarHtml } from "@/lib/wa/exportar-html";
import { Painel } from "@/components/wa/Graficos";
import { TabelaOrgaos, TabelaResumo, type Foco } from "@/components/wa/TabelaResumo";
import { CampoOrgao } from "@/components/wa/CampoOrgao";
import { noOrgao, rotuloOrgao } from "@/lib/wa/orgaos";
import {
  FAIXAS,
  atendimentosPorServicoDia,
  naFaixa,
  periodoAnterior,
  resumir,
  somarAtendimentos,
  taxaAvaliacao,
  type FaixaNota,
} from "@/lib/wa/agrupamento";
import { CORES, addDays, fmtData, fmtDataCurta, fmtNum, fmtPct, fmtQtdPct } from "@/lib/wa/calc";
import {
  CRITERIOS_CANAL,
  CRITERIOS_SERVICO,
  comentarioValidoParaAnalise,
  type Avaliacao,
} from "@/lib/wa/avaliacoes";
import { useAppState } from "@/lib/wa/store";
import { DATA_INICIAL } from "@/lib/wa/types";

const BADGE_SENT: Record<string, string> = {
  positivo: "bg-sent-pos-soft text-sent-pos",
  neutro: "bg-sent-neu-soft text-sent-neu",
  negativo: "bg-sent-neg-soft text-sent-neg",
};

export const Route = createFileRoute("/avaliacoes")({
  head: () => ({
    meta: [
      { title: "Avaliações — Serviços no WhatsApp" },
      {
        name: "description",
        content:
          "Percepção do cidadão sobre o canal e sobre a execução dos serviços públicos disponibilizados pelo WhatsApp.",
      },
      { property: "og:title", content: "Avaliações — Serviços no WhatsApp" },
      {
        property: "og:description",
        content: "Notas, critérios e comentários dos cidadãos sobre os serviços no WhatsApp.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <Avaliacoes />,
});

const num = (n: number, dec = 0) =>
  n.toLocaleString("pt-BR", { minimumFractionDigits: dec, maximumFractionDigits: dec });

const ATALHOS = [
  { id: "recente", label: "Dia mais recente" },
  { id: "anterior", label: "Dia anterior" },
  { id: "7", label: "Últimos 7 dias" },
  { id: "30", label: "Últimos 30 dias" },
];

const SENTIMENTOS = ["positivo", "neutro", "negativo"] as const;
const ROTULO_SENT: Record<string, string> = {
  positivo: "Positivo",
  neutro: "Neutro",
  negativo: "Negativo",
};

const media = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);

function bloco(lista: Avaliacao[], campo: keyof Avaliacao, criterios: string[]) {
  const marcados = lista.filter((a) => (a[campo] as boolean[]).some(Boolean));
  const base = marcados.length;
  return {
    base,
    itens: criterios
      .map((nome, i) => {
        const qtd = marcados.filter((a) => (a[campo] as boolean[])[i]).length;
        return { nome, qtd, pct: base ? (qtd / base) * 100 : 0 };
      })
      .sort((a, b) => b.qtd - a.qtd),
  };
}

export function Avaliacoes({
  modo = "avaliacoes",
}: { modo?: "avaliacoes" | "comentarios" } = {}) {
  const state = useAppState();
  const avaliacoesBase = state.avaliacoes;

  const datasBase = useMemo(
    () => [...new Set(avaliacoesBase.map((a) => a.data))].sort(),
    [avaliacoesBase],
  );
  const primeira = datasBase[0] ?? DATA_INICIAL;
  const ultima = datasBase[datasBase.length - 1] ?? DATA_INICIAL;

  const [filtros, setFiltros] = useState({
    atalho: modo === "avaliacoes" ? "30" : "inicio",
    dataInicio: DATA_INICIAL,
    dataFim: ultima,
    orgao: "todos",
    servico: "todos",
    canal: "todos",
    faixa: "todas" as FaixaNota,
  });
  const [draft, setDraft] = useState(filtros);

  const [sentimentoFiltro, setSentimentoFiltro] = useState("todos");
  const [comparar, setComparar] = useState(false);
  // Linha da tabela de resumo escolhida para filtrar a lista de comentários
  const [foco, setFoco] = useState<Foco | null>(null);

  // Os dados chegam do banco de forma assíncrona: ajusta o período a todo o histórico disponível.
  useEffect(() => {
    if (ultima === DATA_INICIAL) return;
    const ini30 = addDays(ultima, -29);
    const inicioPadrao = modo === "avaliacoes" ? (ini30 < primeira ? primeira : ini30) : primeira;
    setFiltros((p) =>
      p.dataInicio === DATA_INICIAL && p.dataFim === DATA_INICIAL
        ? { ...p, dataInicio: inicioPadrao, dataFim: ultima }
        : p,
    );
    setDraft((p) =>
      p.dataInicio === DATA_INICIAL && p.dataFim === DATA_INICIAL
        ? { ...p, atalho: modo === "avaliacoes" ? "30" : p.atalho, dataInicio: inicioPadrao, dataFim: ultima }
        : p,
    );
  }, [primeira, ultima, modo]);


  // A linha escolhida na tabela de resumo deixa de valer quando o recorte muda
  useEffect(() => setFoco(null), [filtros]);

  // Serviços do órgão escolhido (todos, quando não há filtro de órgão); as avaliações são ligadas ao serviço pelo nome
  const servicosEscopo = useMemo(
    () => state.servicos.filter((s) => noOrgao(s, draft.orgao)),
    [state.servicos, draft.orgao],
  );
  // Serviços do órgão já aplicado (a tabela por serviço não lista os de outros órgãos)
  const servicosEscopoAplicado = useMemo(
    () => state.servicos.filter((s) => noOrgao(s, filtros.orgao)),
    [state.servicos, filtros.orgao],
  );
  const orgaoPorNome = useMemo(() => new Map(state.servicos.map((s) => [s.nome, s.orgao] as const)), [state.servicos]);
  const servicosNomes = useMemo(
    () =>
      draft.orgao === "todos"
        ? [...new Set([...state.servicos.map((s) => s.nome), ...avaliacoesBase.map((a) => a.servico)])]
        : servicosEscopo.map((s) => s.nome),
    [state.servicos, avaliacoesBase, draft.orgao, servicosEscopo],
  );
  const noOrgaoFiltro = (a: { servico: string }) =>
    filtros.orgao === "todos" || (orgaoPorNome.get(a.servico) ?? "") === filtros.orgao;

  function aplicarAtalho(id: string) {
    if (id === "custom") {
      setDraft((p) => ({ ...p, atalho: id }));
      return;
    }
    let inicio = primeira;
    let fim = ultima;
    if (id === "recente") inicio = fim = ultima;
    if (id === "anterior") {
      const ant = datasBase[datasBase.length - 2] ?? ultima;
      inicio = fim = ant;
    }
    if (id === "7") inicio = addDays(ultima, -6);
    if (id === "30") inicio = addDays(ultima, -29);
    if (inicio < primeira) inicio = primeira;
    const novo = { ...draft, atalho: id, dataInicio: inicio, dataFim: fim };
    setDraft(novo);
    setFiltros(novo);
  }

  const lista = useMemo(
    () =>
      avaliacoesBase.filter(
        (a) =>
          a.data >= filtros.dataInicio &&
          a.data <= filtros.dataFim &&
          (filtros.servico === "todos" || a.servico === filtros.servico) &&
          noOrgaoFiltro(a) &&
          (filtros.canal === "todos" || a.canal === filtros.canal) &&
          naFaixa(a, filtros.faixa),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filtros, avaliacoesBase, orgaoPorNome],
  );

  // Período imediatamente anterior, do mesmo tamanho, com os mesmos filtros de serviço, canal e faixa
  const anterior = useMemo(() => {
    if (!comparar) return null;
    const p = periodoAnterior(filtros.dataInicio, filtros.dataFim);
    const dele = avaliacoesBase.filter(
      (a) =>
        a.data >= p.inicio &&
        a.data <= p.fim &&
        (filtros.servico === "todos" || a.servico === filtros.servico) &&
        noOrgaoFiltro(a) &&
        (filtros.canal === "todos" || a.canal === filtros.canal) &&
        naFaixa(a, filtros.faixa),
    );
    return { ...p, resumo: resumir(dele, comentarioValidoParaAnalise) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [comparar, filtros, avaliacoesBase, orgaoPorNome]);
  const atualResumo = useMemo(() => resumir(lista, comentarioValidoParaAnalise), [lista]);

  // Taxa de avaliação: avaliações do recorte ÷ atendimentos do mesmo serviço e período
  const atendimentos = useMemo(
    () => atendimentosPorServicoDia(state.registros, state.servicos),
    [state.registros, state.servicos],
  );
  // Um serviço, os serviços do órgão escolhido ou todos
  const servicoSel: string | string[] | undefined =
    filtros.servico !== "todos"
      ? filtros.servico
      : filtros.orgao !== "todos"
        ? state.servicos.filter((s) => s.orgao === filtros.orgao).map((s) => s.nome)
        : undefined;
  const atendPeriodo = somarAtendimentos(atendimentos, filtros.dataInicio, filtros.dataFim, servicoSel);
  const taxa = taxaAvaliacao(lista.length, atendPeriodo);
  const taxaAnterior = anterior
    ? taxaAvaliacao(
        anterior.resumo.n,
        somarAtendimentos(atendimentos, anterior.inicio, anterior.fim, servicoSel),
      )
    : null;

  const notasCanal = lista.filter((a) => a.notaCanal !== null).map((a) => a.notaCanal!);
  const notasServico = lista.filter((a) => a.notaServico !== null).map((a) => a.notaServico!);
  // Mais recente primeiro; empate na data mantém a ordem inversa de inserção.
  const comentarios = lista
    .map((a, idx) => ({ a, idx }))
    .filter(({ a }) => comentarioValidoParaAnalise(a))
    .sort((x, y) => (x.a.data === y.a.data ? y.idx - x.idx : x.a.data < y.a.data ? 1 : -1))
    .map(({ a }) => a);

  // Os comentários seguem o filtro principal; apenas o sentimento é específico da seção.
  const comentariosFiltrados = useMemo(
    () =>
      comentarios.filter(
        (a) =>
          (sentimentoFiltro === "todos" || a.sentimento === sentimentoFiltro) &&
          (!foco || ((foco.data === null || a.data === foco.data) && (foco.servico === null || a.servico === foco.servico))),
      ),
    [comentarios, sentimentoFiltro, foco],
  );


  const dias = useMemo(() => {
    const set = [...new Set(avaliacoesBase.map((a) => a.data))]
      .concat(
        [...new Set(state.registros.filter((r) => r.situacao === "ativo").map((r) => r.data))],
      )
      .filter((dt) => dt >= filtros.dataInicio && dt <= filtros.dataFim);
    return [...new Set(set)].sort();
  }, [filtros, state.registros, avaliacoesBase]);

  const serie = dias.map((dt) => {
    const doDia = lista.filter((a) => a.data === dt);
    const c = doDia.filter((a) => a.notaCanal !== null).map((a) => a.notaCanal!);
    return {
      rotulo: fmtDataCurta(dt),
      data: dt,
      avaliacoes: doDia.length,
      canal: media(c),
      servico: media(doDia.filter((a) => a.notaServico !== null).map((a) => a.notaServico!)),
    };
  });

  const distribuicao = (valores: number[]) =>
    Array.from({ length: 11 }, (_, n) => ({
      nota: String(n),
      qtd: valores.filter((v) => v === n).length,
      pct: valores.length ? (valores.filter((v) => v === n).length / valores.length) * 100 : 0,
    }));

  const blocos = [
    { titulo: "O que podemos melhorar? – Canal", ...bloco(lista, "canalMelhorar", CRITERIOS_CANAL), grupo: "Canal – O que podemos melhorar?" },
    { titulo: "Por que não uma nota 10? – Canal", ...bloco(lista, "canalPorque", CRITERIOS_CANAL), grupo: "Canal – Por que não uma nota 10?" },
    { titulo: "O que você mais gostou? – Canal", ...bloco(lista, "canalGostou", CRITERIOS_CANAL), grupo: "Canal – O que você mais gostou?" },
  ];
  const blocosServico = [
    { titulo: "O que podemos melhorar? – Execução do serviço", ...bloco(lista, "servicoMelhorar", CRITERIOS_SERVICO), grupo: "Serviço – O que podemos melhorar?" },
    { titulo: "Por que não uma nota 10? – Execução do serviço", ...bloco(lista, "servicoPorque", CRITERIOS_SERVICO), grupo: "Serviço – Por que não uma nota 10?" },
    { titulo: "O que você mais gostou? – Execução do serviço", ...bloco(lista, "servicoGostou", CRITERIOS_SERVICO), grupo: "Serviço – O que você mais gostou?" },
  ];

  // Percentual = quantidade da categoria ÷ total de comentários classificados × 100.
  const totalClassificado = comentarios.filter((c) =>
    (SENTIMENTOS as readonly string[]).includes(c.sentimento),
  ).length;
  const sentimentos = SENTIMENTOS.map((s) => {
    const qtd = comentarios.filter((c) => c.sentimento === s).length;
    const pct = totalClassificado ? (qtd / totalClassificado) * 100 : 0;
    return {
      nome: ROTULO_SENT[s]!,
      qtd,
      pct,
      rotulo: fmtQtdPct(qtd, pct),
    };
  });

  function exportarExcel() {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([
        ["Data", "Serviço", "Canal", "Nota do canal", "Nota da execução do serviço"],
        ...lista.map((a) => [fmtData(a.data), a.servico, a.canal, a.notaCanal ?? "–", a.notaServico ?? "–"]),
      ]),
      "Resumo das avaliações",
    );
    const linhasCrit = (bs: typeof blocos) =>
      bs.flatMap((b) =>
        b.itens.map((i) => [b.grupo, i.nome, i.qtd, Number(i.pct.toFixed(1))]),
      );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([
        ["Grupo", "Critério", "Quantidade", "Percentual (%)"],
        ...linhasCrit(blocos),
      ]),
      "Critérios do canal",
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([
        ["Grupo", "Critério", "Quantidade", "Percentual (%)"],
        ...linhasCrit(blocosServico),
      ]),
      "Critérios do serviço",
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([
        ["Data", "Serviço", "Canal", "Comentário", "Sentimento"],
        ...comentariosFiltrados.map((c) => [
          fmtData(c.data),
          c.servico,
          c.canal,
          c.comentario,
          ROTULO_SENT[c.sentimento] ?? "—",
        ]),
      ]),
      "Comentários",
    );
    XLSX.writeFile(wb, `avaliacoes-servicos-whatsapp-${filtros.dataInicio}-a-${filtros.dataFim}.xlsx`);
  }

  const nomeServicoFiltro =
    filtros.servico === "todos" ? "Todos os serviços" : filtros.servico;
  const nomeOrgaoFiltro = filtros.orgao === "todos" ? "" : ` • Órgão: ${rotuloOrgao(filtros.orgao)}`;
  const nomeCanalFiltro = filtros.canal === "todos" ? "Todos os canais" : filtros.canal;
  const nomeSentimentoFiltro =
    sentimentoFiltro === "todos" ? "Todos" : (ROTULO_SENT[sentimentoFiltro] ?? "Todos");
  const resumoRecorte = `Período de ${fmtData(filtros.dataInicio)} a ${fmtData(
    filtros.dataFim,
  )}${nomeOrgaoFiltro} • Serviço: ${nomeServicoFiltro} • Canal: ${nomeCanalFiltro} • Sentimento: ${nomeSentimentoFiltro}${
    filtros.faixa === "todas" ? "" : ` • Nota: ${FAIXAS.find((f) => f.id === filtros.faixa)?.rotulo}`
  }`;

  function imprimirComentarios() {
    const esc = (t: string) =>
      String(t)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    const emissao = new Date().toLocaleString("pt-BR");
    const linhas = comentariosFiltrados
      .map(
        (c) => `<tr>
        <td class="nw">${esc(fmtData(c.data))}</td>
        <td>${esc(c.servico)}</td>
        <td class="nw">${esc(c.canal)}</td>
        <td class="com">${esc(c.comentario)}</td>
        <td class="nw">${esc(ROTULO_SENT[c.sentimento] ?? "—")}</td>
      </tr>`,
      )
      .join("");

    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8" />
    <title>Relatório de Comentários dos Cidadãos</title>
    <style>
      @page { size: A4; margin: 14mm; }
      * { box-sizing: border-box; }
      body { font-family: Arial, Helvetica, sans-serif; color: #1a1a1a; font-size: 11pt; margin: 0; }
      h1 { font-size: 13pt; margin: 0 0 2mm; }
      h2 { font-size: 12pt; margin: 0 0 3mm; }
      .meta { font-size: 9.5pt; color: #444; margin-bottom: 5mm; line-height: 1.5; }
      table { width: 100%; border-collapse: collapse; table-layout: fixed; }
      thead { display: table-header-group; }
      tr { page-break-inside: avoid; }
      th, td { border: 1px solid #999; padding: 2mm 2.5mm; text-align: left; vertical-align: top;
               font-size: 9.5pt; word-wrap: break-word; overflow-wrap: anywhere; }
      th { background: #eef3ee; font-size: 9pt; text-transform: uppercase; }
      .nw { white-space: nowrap; }
      .com { white-space: pre-line; }
      col.c1 { width: 20mm; } col.c2 { width: 40mm; } col.c3 { width: 22mm; } col.c5 { width: 22mm; }
    </style></head><body>
      <h1>Painel de Monitoramento dos Serviços no WhatsApp</h1>
      <h2>Relatório de Comentários dos Cidadãos</h2>
      <div class="meta">
        Período: ${esc(fmtData(filtros.dataInicio))} a ${esc(fmtData(filtros.dataFim))}<br />
        Serviço: ${esc(nomeServicoFiltro)}<br />
        Canal: ${esc(nomeCanalFiltro)}<br />
        Sentimento: ${esc(nomeSentimentoFiltro)}<br />
        Comentários exibidos: ${comentariosFiltrados.length}<br />
        Emissão: ${esc(emissao)}
      </div>
      <table>
        <colgroup><col class="c1" /><col class="c2" /><col class="c3" /><col /><col class="c5" /></colgroup>
        <thead><tr><th>Data</th><th>Serviço</th><th>Canal</th><th>Comentário</th><th>Sentimento</th></tr></thead>
        <tbody>${linhas || '<tr><td colspan="5">Não há comentários no recorte selecionado.</td></tr>'}</tbody>
      </table>
    </body></html>`;

    const win = window.open("", "_blank", "width=980,height=800");
    if (!win) return;
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 300);
  }

  const campo = "w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground";
  const eixo = { fontSize: 12, fill: "var(--muted-foreground)" };

  return (
    <div>
      {modo === "comentarios" && (
        <div className="mb-5">
          <h2 className="text-lg font-semibold uppercase tracking-wide text-foreground">
            Comentários dos cidadãos
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Análise dos comentários registrados nas avaliações dos serviços disponibilizados pelo
            WhatsApp.
          </p>
        </div>
      )}
      <section
        aria-label="Filtros das avaliações"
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

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-xs text-muted-foreground" htmlFor="a-inicio">
              Data inicial
            </label>
            <input
              id="a-inicio"
              type="date"
              min={primeira}
              max={ultima}
              className={campo}
              value={draft.dataInicio}
              onChange={(e) => {
                const novo = { ...draft, dataInicio: e.target.value, atalho: "custom" };
                setDraft(novo);
                if (e.target.value) setFiltros(novo);
              }}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground" htmlFor="a-fim">
              Data final
            </label>
            <input
              id="a-fim"
              type="date"
              min={primeira}
              max={ultima}
              className={campo}
              value={draft.dataFim}
              onChange={(e) => {
                const novo = { ...draft, dataFim: e.target.value, atalho: "custom" };
                setDraft(novo);
                if (e.target.value) setFiltros(novo);
              }}
            />
          </div>
          <CampoOrgao
            id="a-orgao"
            className={campo}
            servicos={state.servicos}
            value={draft.orgao}
            onChange={(v) => {
              // Em cascata: trocar o órgão limpa o serviço escolhido se ele não for desse órgão
              const servicoOk =
                draft.servico === "todos" ||
                state.servicos.some((s) => s.nome === draft.servico && noOrgao(s, v));
              const novo = { ...draft, orgao: v, servico: servicoOk ? draft.servico : "todos" };
              setDraft(novo);
              setFiltros(novo);
            }}
          />
          <div>
            <label className="mb-1 block text-xs text-muted-foreground" htmlFor="a-servico">
              Serviço
            </label>
            <select
              id="a-servico"
              className={campo}
              value={draft.servico}
              onChange={(e) => {
                const novo = { ...draft, servico: e.target.value };
                setDraft(novo);
                setFiltros(novo);
              }}
            >
              <option value="todos">Todos os serviços</option>
              {servicosNomes.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground" htmlFor="a-faixa">
              Faixa de nota do serviço
            </label>
            <select
              id="a-faixa"
              className={campo}
              value={draft.faixa}
              onChange={(e) => {
                const novo = { ...draft, faixa: e.target.value as FaixaNota };
                setDraft(novo);
                setFiltros(novo);
              }}
            >
              {FAIXAS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.rotulo}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="mt-3 flex w-fit cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={comparar} onChange={(e) => setComparar(e.target.checked)} />
          Comparar com o período anterior
          {anterior && (
            <span className="text-xs text-muted-foreground">
              ({fmtData(anterior.inicio)} a {fmtData(anterior.fim)})
            </span>
          )}
        </label>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            onClick={() => setFiltros(draft)}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Aplicar filtros
          </button>
          <button
            onClick={() => {
              const limpo = {
                atalho: "inicio",
                dataInicio: primeira,
                dataFim: ultima,
                orgao: "todos",
                servico: "todos",
                canal: "todos",
                faixa: "todas" as FaixaNota,
              };
              setComparar(false);
              setDraft(limpo);

              setFiltros(limpo);
            }}
            className="rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:bg-accent"
          >
            Limpar filtros
          </button>
          <button
            onClick={() => window.print()}
            className="rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:bg-accent"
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
            onClick={() => exportarHtml(`avaliacoes-servicos-whatsapp-${filtros.dataInicio}-a-${filtros.dataFim}.html`, modo === "comentarios" ? "Comentários" : "Avaliações")}
            className="rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:bg-accent"
          >
            Exportar em HTML
          </button>
        </div>
      </section>

      {modo === "avaliacoes" && (<>
      <Painel titulo="Indicadores das avaliações">
        <p className="text-sm text-muted-foreground">
          Período de {fmtData(filtros.dataInicio)} a {fmtData(filtros.dataFim)}
          {filtros.orgao === "todos" ? "" : ` • Órgão: ${rotuloOrgao(filtros.orgao)}`} • Serviço:{" "}
          {filtros.servico === "todos" ? "Todos os serviços" : filtros.servico} • Canal: WhatsApp

        </p>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <dt className="text-xs text-muted-foreground">Total de avaliações válidas</dt>
            <dd className="text-xl font-semibold tabular-nums">{fmtNum(lista.length)}</dd>
            {anterior && <Variacao atual={atualResumo.n} antes={anterior.resumo.n} casas={0} />}
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Nota média do canal</dt>
            <dd className="text-xl font-semibold tabular-nums">
              {media(notasCanal) === null ? "–" : num(media(notasCanal)!, 2)}
            </dd>
            {anterior && <Variacao atual={atualResumo.notaCanal} antes={anterior.resumo.notaCanal} casas={2} />}
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Nota média da execução do serviço</dt>
            <dd className="text-xl font-semibold tabular-nums">
              {media(notasServico) === null ? "–" : num(media(notasServico)!, 2)}
            </dd>
            {anterior && <Variacao atual={atualResumo.notaServico} antes={anterior.resumo.notaServico} casas={2} />}
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Registros com comentários</dt>
            <dd className="text-xl font-semibold tabular-nums">{fmtNum(comentarios.length)}</dd>
            {anterior && <Variacao atual={atualResumo.comentarios} antes={anterior.resumo.comentarios} casas={0} />}
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Taxa de avaliação (% dos atendimentos)</dt>
            <dd className="text-xl font-semibold tabular-nums">{taxa === null ? "–" : fmtPct(taxa)}</dd>
            <p className="mt-0.5 text-xs font-normal text-muted-foreground tabular-nums">
              {fmtNum(lista.length)} de {fmtNum(atendPeriodo)} atendimentos
            </p>
            {anterior && <Variacao atual={taxa} antes={taxaAnterior} casas={1} />}
          </div>
        </dl>
      </Painel>

      <Painel
        titulo="Evolução diária das avaliações"
        descricao="Dias sem avaliação não recebem nota média; a ausência é exibida como “–”."
      >
        {serie.length < 2 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            O período selecionado tem um dia só. O gráfico de evolução aparece a partir de dois dias; os números do dia
            estão nos indicadores e na tabela abaixo.
          </p>
        ) : (
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={serie}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="rotulo" tick={eixo} />
            <YAxis yAxisId="q" allowDecimals={false} tick={eixo} />
            <YAxis yAxisId="n" orientation="right" domain={[0, 10]} tick={eixo} />
            <Tooltip
              formatter={(v, n) => [
                v === null || v === undefined ? "–" : num(Number(v), n === "Avaliações" ? 0 : 2),
                n,
              ]}
            />
            <Legend />
            <Line yAxisId="q" type="monotone" dataKey="avaliacoes" name="Avaliações" stroke={CORES[0]} strokeWidth={2} dot={{ r: 3 }} />
            <Line yAxisId="n" type="monotone" dataKey="canal" name="Nota média do canal" stroke={CORES[2]} strokeWidth={2} dot={{ r: 3 }} connectNulls={false} />
            <Line yAxisId="n" type="monotone" dataKey="servico" name="Nota média do serviço" stroke={CORES[3]} strokeWidth={2} dot={{ r: 3 }} connectNulls={false} />
          </LineChart>
        </ResponsiveContainer>
        )}
      </Painel>

      <TabelaOrgaos
        variante="notas"
        lista={lista}
        servicos={state.servicos}
        dataInicio={filtros.dataInicio}
        dataFim={filtros.dataFim}
        atendimentos={atendimentos}
      />

      <TabelaResumo
        variante="notas"
        lista={lista}
        servicos={servicosEscopoAplicado}
        dias={dias}
        dataInicio={filtros.dataInicio}
        dataFim={filtros.dataFim}
        atendimentos={atendimentos}
        servicoFiltro={filtros.servico}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Painel titulo="Distribuição das notas – Canal">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={distribuicao(notasCanal)}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="nota" tick={eixo} />
              <YAxis allowDecimals={false} tick={eixo} />
              <Tooltip formatter={(v) => [fmtNum(Number(v)), "Avaliações"]} />
              <Bar dataKey="qtd" name="Avaliações" fill={CORES[0]} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Painel>

        <Painel titulo="Distribuição das notas – Execução do serviço">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={distribuicao(notasServico)}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="nota" tick={eixo} />
              <YAxis allowDecimals={false} tick={eixo} />
              <Tooltip formatter={(v) => [fmtNum(Number(v)), "Avaliações"]} />
              <Bar dataKey="qtd" name="Avaliações" fill={CORES[1]} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Painel>
      </div>

      <h2 className="mb-3 mt-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        Critérios que justificam a nota do canal
      </h2>
      <div className="grid gap-6 lg:grid-cols-3">
        {blocos.map((b) => (
          <BlocoCriterios key={b.titulo} {...b} cor={CORES[0]!} />
        ))}
      </div>

      <h2 className="mb-3 mt-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        Critérios que justificam a nota da execução do serviço
      </h2>
      <div className="grid gap-6 lg:grid-cols-3">
        {blocosServico.map((b) => (
          <BlocoCriterios key={b.titulo} {...b} cor={CORES[1]!} />
        ))}
      </div>
      </>)}

      {modo === "comentarios" && (<>
      <Painel
        titulo="Sentimento dos comentários"
        descricao={`Classificação baseada exclusivamente no conteúdo do texto escrito pelo cidadão. Total classificado: ${fmtNum(totalClassificado)} • ${resumoRecorte.replace(/ • Sentimento:.*$/, "")}`}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { chave: "todos", nome: "Total de comentários", qtd: totalClassificado, pct: totalClassificado ? 100 : 0, cls: "border-border bg-secondary text-foreground", ativoCls: "border-foreground/60" },
            ...sentimentos.map((s, i) => ({
              ...s,
              chave: SENTIMENTOS[i] as string,
              nome: s.nome + "s",
              cls: ["border-sent-pos/40 bg-sent-pos-soft text-sent-pos", "border-sent-neu/40 bg-sent-neu-soft text-sent-neu", "border-sent-neg/40 bg-sent-neg-soft text-sent-neg"][i]!,
              ativoCls: ["border-sent-pos", "border-sent-neu", "border-sent-neg"][i]!,
            })),
          ].map((c) => {
            const ativo = sentimentoFiltro === c.chave;
            return (
              <button
                type="button"
                key={c.nome}
                aria-pressed={ativo}
                onClick={() => setSentimentoFiltro(c.chave)}
                className={`rounded-xl border p-4 text-left transition hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${c.cls} ${ativo ? `border-2 shadow-md filtro-card-ativo ${c.ativoCls}` : "border"}`}
              >
                <p className="text-xs font-semibold uppercase tracking-wide">{c.nome}</p>
                <p className="mt-2 text-3xl font-bold tabular-nums">{fmtNum(c.qtd)}</p>
                <p className="mt-1 text-sm font-medium tabular-nums">{num(c.pct, 1)}%</p>
                {anterior && (
                  <Variacao
                    atual={c.qtd}
                    antes={
                      c.chave === "todos"
                        ? anterior.resumo.classificados
                        : (anterior.resumo[
                            (c.chave === "positivo" ? "positivos" : c.chave === "neutro" ? "neutros" : "negativos") as
                              | "positivos"
                              | "neutros"
                              | "negativos"
                          ] as number)
                    }
                    casas={0}
                  />
                )}
              </button>
            );
          })}
        </div>
      </Painel>

      <TabelaOrgaos variante="comentarios" lista={lista} servicos={state.servicos} dataFim={filtros.dataFim} />

      <TabelaResumo
        variante="comentarios"
        lista={lista}
        servicos={servicosEscopoAplicado}
        dias={dias}
        dataFim={filtros.dataFim}
        servicoFiltro={filtros.servico}
        foco={foco}
        onFoco={setFoco}
      />

      <Painel
        titulo="Comentários dos cidadãos"
        descricao={`Comentários exibidos: ${fmtNum(comentariosFiltrados.length)} • ${resumoRecorte}`}
      >
        {foco && (
          <p className="mb-3 flex flex-wrap items-center gap-2 text-sm print:hidden">
            <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium">
              Filtrado pela tabela:{" "}
              {[foco.data ? fmtData(foco.data) : null, foco.servico].filter(Boolean).join(" • ")}
            </span>
            <button type="button" className="text-xs underline" onClick={() => setFoco(null)}>
              Remover
            </button>
          </p>
        )}
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3 print:hidden">
          <div className="w-full sm:w-64">
            <label className="mb-1 block text-xs text-muted-foreground" htmlFor="c-sent">
              Sentimento
            </label>
            <select
              id="c-sent"
              className={campo}
              value={sentimentoFiltro}
              onChange={(e) => setSentimentoFiltro(e.target.value)}
            >
              <option value="todos">Todos</option>
              {SENTIMENTOS.map((s) => (
                <option key={s} value={s}>
                  {ROTULO_SENT[s]}
                </option>
              ))}
            </select>
          </div>
          <button
            onClick={imprimirComentarios}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Imprimir comentários
          </button>
        </div>

        {comentariosFiltrados.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Não há comentários registrados para o recorte selecionado.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                  <th className="py-2 pr-4">Data</th>
                  <th className="py-2 pr-4">Serviço</th>
                  <th className="py-2 pr-4">Canal</th>
                  <th className="py-2 pr-4">Comentário</th>
                  <th className="py-2 pr-4">Sentimento</th>
                </tr>
              </thead>
              <tbody>
                {comentariosFiltrados.map((c, i) => (

                  <tr key={`${c.data}-${i}`} className="border-b border-border/60 align-top">
                    <td className="py-2.5 pr-4 whitespace-nowrap">{fmtData(c.data)}</td>
                    <td className="py-2.5 pr-4">{c.servico}</td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">{c.canal}</td>
                    <td className="py-2.5 pr-4 whitespace-pre-line">{c.comentario}</td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      {ROTULO_SENT[c.sentimento] ? (
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${BADGE_SENT[c.sentimento] ?? ""}`}>
                          {ROTULO_SENT[c.sentimento]}
                        </span>
                      ) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Painel>
      </>)}
    </div>
  );
}

function BlocoCriterios({
  titulo,
  base,
  itens,
  cor,
}: {
  titulo: string;
  base: number;
  itens: { nome: string; qtd: number; pct: number }[];
  cor: string;
}) {
  return (
    <Painel titulo={titulo} descricao={`Base de respondentes do bloco: ${fmtNum(base)}`}>
      <ResponsiveContainer width="100%" height={200}>
        <BarChart data={itens} layout="vertical" margin={{ left: 10 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis type="number" allowDecimals={false} tick={eixoPadrao} />
          <YAxis type="category" dataKey="nome" width={130} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
          <Tooltip
            formatter={(v, _n, p) => [
              fmtQtdPct(Number(v), Number(p.payload.pct)),
              "Marcações",
            ]}
          />
          <Bar dataKey="qtd" name="Marcações" fill={cor} radius={[0, 4, 4, 0]} />
        </BarChart>
      </ResponsiveContainer>
      <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
        {itens.map((i) => (
          <li key={i.nome} className="flex justify-between gap-2">
            <span>{i.nome}</span>
            <span className="tabular-nums">
              {fmtQtdPct(i.qtd, i.pct)}
            </span>
          </li>
        ))}
      </ul>
    </Painel>
  );
}

const eixoPadrao = { fontSize: 12, fill: "var(--muted-foreground)" };

/** Valor do período anterior e a diferença para o atual (aparece só com "Comparar" ligado). */
function Variacao({ atual, antes, casas }: { atual: number | null; antes: number | null; casas: number }) {
  if (atual === null || antes === null) {
    return <p className="mt-0.5 text-xs font-normal text-muted-foreground">Anterior: –</p>;
  }
  const d = atual - antes;
  const sinal = d > 0 ? "+" : d < 0 ? "−" : "";
  return (
    <p className="mt-0.5 text-xs font-normal text-muted-foreground tabular-nums">
      Anterior: {num(antes, casas)} ({sinal}
      {num(Math.abs(d), casas)})
    </p>
  );
}
