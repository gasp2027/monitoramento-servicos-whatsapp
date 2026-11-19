import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { chamar, useSessaoConfig } from "@/lib/wa/config-api";
import { useAppState, recarregar } from "@/lib/wa/store";
import { fmtData } from "@/lib/wa/calc";
import {
  comentarioValidoParaAnalise,
  type Avaliacao,
  type Sentimento,
} from "@/lib/wa/avaliacoes";
import { classificarSentimento } from "@/lib/wa/sentimento";

type Contagem = Record<string, number>;

/** Motivos de inconsistência de um comentário classificado. */
export function inconsistencias(a: Avaliacao): string[] {
  const motivos: string[] = [];
  const nota = a.notaServico ?? a.notaCanal;
  if (!a.sentimento) motivos.push("Sem rótulo de sentimento");
  if (a.sentimento === "positivo" && nota != null && nota <= 5)
    motivos.push(`Rótulo positivo com nota baixa (${nota})`);
  if (a.sentimento === "negativo" && nota != null && nota >= 9)
    motivos.push(`Rótulo negativo com nota alta (${nota})`);
  const sugerido = classificarSentimento(a.comentario, {
    canal: a.notaCanal,
    servico: a.notaServico,
  });
  if (sugerido && a.sentimento && sugerido !== a.sentimento)
    motivos.push(`Leitura do texto sugere “${sugerido}”`);
  return motivos;
}

export const Route = createFileRoute("/revisao-comentarios")({
  head: () => ({
    meta: [
      { title: "Revisão de comentários — Serviços no WhatsApp" },
      {
        name: "description",
        content:
          "Revisão manual da classificação de sentimento dos comentários das avaliações dos serviços no WhatsApp.",
      },
      { property: "og:title", content: "Revisão de comentários — Serviços no WhatsApp" },
      {
        property: "og:description",
        content: "Corrija o rótulo de sentimento de cada comentário e salve no banco de dados.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RevisaoComentarios,
});

const OPCOES: { valor: Sentimento; rotulo: string; cor: string }[] = [
  { valor: "positivo", rotulo: "Positivo", cor: "bg-sent-pos text-white" },
  { valor: "neutro", rotulo: "Neutro", cor: "bg-sent-neu text-white" },
  { valor: "negativo", rotulo: "Negativo", cor: "bg-sent-neg text-white" },
];

export function RevisaoComentarios() {
  const state = useAppState();
  const sessao = useSessaoConfig();
  const podeEditar = sessao !== null;
  const [filtro, setFiltro] = useState<string>("todos");
  const [busca, setBusca] = useState("");
  const [salvando, setSalvando] = useState<string | null>(null);

  const comTexto = useMemo(
    () => state.avaliacoes.filter(comentarioValidoParaAnalise),
    [state.avaliacoes],
  );

  const alertas = useMemo(() => {
    const mapa = new Map<string, string[]>();
    comTexto.forEach((a, i) => {
      const motivos = inconsistencias(a);
      if (motivos.length) mapa.set(a.id ?? `${a.data}-${i}`, motivos);
    });
    return mapa;
  }, [comTexto]);

  const comentarios = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return comTexto
      .filter((a, i) =>
        filtro === "todos"
          ? true
          : filtro === "alertas"
            ? alertas.has(a.id ?? `${a.data}-${i}`)
            : (a.sentimento || "sem") === filtro,
      )
      .filter((a) => (termo ? a.comentario.toLowerCase().includes(termo) : true))
      .sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
  }, [comTexto, alertas, filtro, busca]);

  async function salvar(id: string | undefined, sentimento: Sentimento) {
    if (!id) {
      toast.error("Comentário sem identificador no banco.");
      return;
    }
    setSalvando(id);
    try {
      await chamar("sentimento_definir", { id, sentimento });
    } catch (e) {
      setSalvando(null);
      toast.error("Não foi possível salvar: " + (e instanceof Error ? e.message : "erro"));
      return;
    }
    setSalvando(null);
    toast.success("Classificação salva.");
    await recarregar();
  }

  const contagem = useMemo(() => {
    const base: Contagem = { positivo: 0, neutro: 0, negativo: 0, sem: 0 };
    for (const a of comTexto) base[a.sentimento || "sem"] = (base[a.sentimento || "sem"] ?? 0) + 1;
    return base;
  }, [comTexto]);

  // Retrato do momento em que a tela foi aberta, para comparar antes/depois.
  const inicialRef = useRef<Contagem | null>(null);
  const [inicial, setInicial] = useState<Contagem | null>(null);
  useEffect(() => {
    if (inicialRef.current || state.carregando || comTexto.length === 0) return;
    inicialRef.current = contagem;
    setInicial(contagem);
  }, [state.carregando, comTexto.length, contagem]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border bg-card p-4 sm:p-5">
        <h2 className="text-lg font-semibold">Revisão de comentários</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Leia cada comentário, ajuste o rótulo de sentimento e a alteração é gravada no banco de
          dados.
        </p>

        {!podeEditar && (
          <p className="mt-3 rounded-xl bg-muted p-3 text-sm">
            Para alterar classificações, entre na aba{" "}
            <Link to="/configuracoes" className="font-medium underline">
              Configurações
            </Link>{" "}
            com seu e-mail autorizado.
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {[
            { id: "todos", label: `Todos (${comentariosTotal(contagem)})` },
            { id: "positivo", label: `Positivos (${contagem['positivo'] ?? 0})` },
            { id: "neutro", label: `Neutros (${contagem['neutro'] ?? 0})` },
            { id: "negativo", label: `Negativos (${contagem['negativo'] ?? 0})` },
            { id: "sem", label: `Sem rótulo (${contagem['sem'] ?? 0})` },
            { id: "alertas", label: `Inconsistências (${alertas.size})` },
          ].map((f) => (
            <button
              key={f.id}
              onClick={() => setFiltro(f.id)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                filtro === f.id
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:bg-accent"
              }`}
            >
              {f.label}
            </button>
          ))}
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar no texto do comentário"
            className="ml-auto w-full rounded-xl border bg-background px-3 py-2 text-sm sm:w-72"
          />
        </div>
      </div>

      <div className="rounded-2xl border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-base font-semibold">Auditoria da classificação</h3>
          <p className="text-xs text-muted-foreground">
            “Antes” = situação ao abrir a tela; “Depois” = situação atual.
          </p>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { id: "positivo", rotulo: "Positivos" },
            { id: "neutro", rotulo: "Neutros" },
            { id: "negativo", rotulo: "Negativos" },
            { id: "sem", rotulo: "Sem rótulo" },
          ].map((l) => {
            const antes = inicial?.[l.id] ?? contagem[l.id] ?? 0;
            const depois = contagem[l.id] ?? 0;
            const delta = depois - antes;
            const total = comentariosTotal(contagem) || 1;
            return (
              <div key={l.id} className="rounded-xl border bg-background p-3">
                <p className="text-xs text-muted-foreground">{l.rotulo}</p>
                <p className="mt-1 text-2xl font-semibold">{depois}</p>
                <p className="text-xs text-muted-foreground">
                  Antes: {antes} · {((depois / total) * 100).toFixed(1)}% do total
                </p>
                <p
                  className={`mt-1 text-xs font-medium ${
                    delta === 0
                      ? "text-muted-foreground"
                      : delta > 0
                        ? "text-emerald-600"
                        : "text-rose-600"
                  }`}
                >
                  {delta === 0 ? "Sem alteração" : `${delta > 0 ? "+" : ""}${delta} nesta revisão`}
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-4 rounded-xl border p-3">
          <p className="text-sm font-medium">
            {alertas.size === 0
              ? "Nenhuma inconsistência encontrada."
              : `${alertas.size} comentário(s) com possível inconsistência`}
          </p>
          {alertas.size > 0 && (
            <>
              <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                {resumoAlertas(alertas).map((m) => (
                  <li key={m.motivo}>
                    • {m.motivo}: {m.qtd}
                  </li>
                ))}
              </ul>
              <button
                onClick={() => setFiltro("alertas")}
                className="mt-3 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
              >
                Ver apenas as inconsistências
              </button>
            </>
          )}
        </div>
      </div>

      {state.carregando && (
        <p className="rounded-2xl border bg-card p-4 text-sm text-muted-foreground">
          Carregando comentários…
        </p>
      )}

      <ul className="space-y-3">
        {comentarios.map((a, i) => (
          <li key={a.id ?? `${a.data}-${i}`} className="rounded-2xl border bg-card p-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>{fmtData(a.data)}</span>
              <span>•</span>
              <span>{a.servico}</span>
              {a.notaServico != null && (
                <>
                  <span>•</span>
                  <span>Nota do serviço: {a.notaServico}</span>
                </>
              )}
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm">{a.comentario}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {OPCOES.map((o) => {
                const ativo = a.sentimento === o.valor;
                return (
                  <button
                    key={o.valor}
                    disabled={!podeEditar || salvando === a.id}
                    onClick={() => void salvar(a.id, o.valor)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
                      ativo ? o.cor : "bg-muted text-muted-foreground hover:bg-accent"
                    }`}
                  >
                    {o.rotulo}
                  </button>
                );
              })}
              {!a.sentimento && (
                <span className="self-center text-xs text-muted-foreground">Sem rótulo</span>
              )}
            </div>
            {(alertas.get(a.id ?? `${a.data}-${i}`) ?? []).length > 0 && (
              <ul className="mt-3 rounded-xl bg-amber-50 p-2 text-xs text-amber-900">
                {(alertas.get(a.id ?? `${a.data}-${i}`) ?? []).map((m) => (
                  <li key={m}>⚠ {m}</li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>

      {!state.carregando && comentarios.length === 0 && (
        <p className="rounded-2xl border bg-card p-4 text-sm text-muted-foreground">
          Nenhum comentário encontrado para o filtro selecionado.
        </p>
      )}
    </div>
  );
}

function comentariosTotal(c: Record<string, number>) {
  return Object.values(c).reduce((s, n) => s + n, 0);
}

/** Agrupa os motivos, removendo detalhes entre parênteses e aspas. */
function resumoAlertas(mapa: Map<string, string[]>) {
  const contas = new Map<string, number>();
  for (const motivos of mapa.values()) {
    for (const m of motivos) {
      const chave = m.replace(/\s*\(.*\)$/, "").replace(/“.*”/, "outro rótulo");
      contas.set(chave, (contas.get(chave) ?? 0) + 1);
    }
  }
  return [...contas.entries()]
    .map(([motivo, qtd]) => ({ motivo, qtd }))
    .sort((a, b) => b.qtd - a.qtd);
}
