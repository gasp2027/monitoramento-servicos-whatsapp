import { useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Avaliacao, Sentimento } from "./avaliacoes";
import {
  DATA_INICIAL,
  type AppState,
  type DiaMonitoramento,
  type Filtros,
  type Perfil,
  type Registro,
  type Servico,
} from "./types";

function initialState(): AppState {
  return {
    servicos: [],
    registros: [],
    avaliacoes: [],
    dias: [],
    filtros: {
      atalho: "inicio",
      dataInicio: DATA_INICIAL,
      dataFim: DATA_INICIAL,
      orgao: "todos",
      servicoId: "todos",
      situacaoServico: "todas",
      origem: "todas",
    },
    usuario: "Administrador",
    perfil: "administrador",
    acessoRestrito: false,
    carregando: true,
    erro: null,
  };
}

let state: AppState = initialState();
let carregado = false;
const listeners = new Set<() => void>();

type OfflineData = Pick<AppState, "servicos" | "registros" | "avaliacoes" | "dias">;

function emit() {
  listeners.forEach((l) => l());
}

function setState(updater: (prev: AppState) => AppState) {
  state = updater(state);
  emit();
}

/* --------------------------- carga a partir do banco --------------------------- */

type ServicoRow = {
  id: string;
  nome: string;
  nome_reduzido: string;
  orgao: string;
  situacao: string;
  inicio_monitoramento: string;
  ordem: number;
  observacao: string;
  created_at: string;
  updated_at: string;
};

type ExecucaoRow = {
  id: string;
  data: string;
  servico_id: string;
  quantidade: number;
  origem: string;
  observacao: string;
  created_at: string;
  updated_at: string;
};

type AvaliacaoRow = {
  id: string;
  data: string;
  servico: string;
  canal: string;
  nota_canal: number | null;
  nota_servico: number | null;
  canal_melhorar: boolean[];
  canal_porque: boolean[];
  canal_gostou: boolean[];
  servico_melhorar: boolean[];
  servico_porque: boolean[];
  servico_gostou: boolean[];
  comentario?: string;
  comentario_valido?: boolean;
  sentimento: string | null;
};

type DiaRow = {
  data: string;
  execucoes_status: string;
  avaliacoes_status: string;
  observacao: string;
  updated_at: string;
};

const TAMANHO_PAGINA_AVALIACOES = 1000;

async function carregarTudo<T>(tabela: string, ordem: string[]): Promise<{ data: T[]; error: { message: string } | null }> {
  const linhas: T[] = [];
  for (let inicio = 0; ; inicio += TAMANHO_PAGINA_AVALIACOES) {
    let q = supabase.from(tabela).select("*");
    for (const o of ordem) q = q.order(o);
    const pagina = await q.range(inicio, inicio + TAMANHO_PAGINA_AVALIACOES - 1);
    if (pagina.error) return { data: linhas, error: pagina.error };
    const recebidas = (pagina.data ?? []) as T[];
    linhas.push(...recebidas);
    if (recebidas.length < TAMANHO_PAGINA_AVALIACOES) break;
  }
  return { data: linhas, error: null };
}

export async function carregarDados() {
  const [servicosRes, execRes, avalRes, diasRes] = await Promise.all([
    supabase.from("servicos").select("*").order("ordem"),
    carregarTudo<ExecucaoRow>("execucoes_diarias", ["data", "id"]),
    carregarTudo<AvaliacaoRow>("avaliacoes", ["data", "id"]),
    carregarTudo<DiaRow>("dias_monitoramento", ["data"]),
  ]);

  const erro =
    servicosRes.error?.message ??
    execRes.error?.message ??
    avalRes.error?.message ??
    diasRes.error?.message ??
    null;

  if (erro) {
    setState((prev) => ({ ...prev, carregando: false, erro }));
    return;
  }

  const servicos: Servico[] = ((servicosRes.data ?? []) as ServicoRow[]).map((s) => ({
    id: s.id,
    nome: s.nome,
    nomeReduzido: s.nome_reduzido,
    orgao: s.orgao,
    situacao: s.situacao === "inativo" ? "inativo" : "ativo",
    inicioMonitoramento: s.inicio_monitoramento,
    ordem: s.ordem,
    observacao: s.observacao,
    criadoEm: s.created_at,
    atualizadoEm: s.updated_at,
  }));

  const registros: Registro[] = ((execRes.data ?? []) as ExecucaoRow[]).map((r) => ({
    id: r.id,
    data: r.data,
    servicoId: r.servico_id,
    quantidade: r.quantidade,
    origem: r.origem === "manual" ? "manual" : "planilha",
    criadoEm: r.created_at,
    criadoPor: "",
    alteradoEm: r.updated_at,
    alteradoPor: null,
    observacao: r.observacao,
    situacao: "ativo",
  }));

  const avaliacoes: Avaliacao[] = ((avalRes.data ?? []) as AvaliacaoRow[]).map((a) => ({
    id: a.id,
    data: a.data,
    servico: a.servico,
    canal: a.canal,
    notaCanal: a.nota_canal,
    notaServico: a.nota_servico,
    canalMelhorar: a.canal_melhorar ?? [],
    canalPorque: a.canal_porque ?? [],
    canalGostou: a.canal_gostou ?? [],
    servicoMelhorar: a.servico_melhorar ?? [],
    servicoPorque: a.servico_porque ?? [],
    servicoGostou: a.servico_gostou ?? [],
    comentario: a.comentario ?? "",
        sentimento: (a.sentimento ?? "") as Sentimento | "",
  }));

  const dias: DiaMonitoramento[] = ((diasRes.data ?? []) as DiaRow[]).map((d) => ({
    data: d.data,
    execucoesStatus: d.execucoes_status,
    avaliacoesStatus: d.avaliacoes_status,
    observacao: d.observacao,
    atualizadoEm: d.updated_at,
  }));

  const datas = [...new Set(registros.map((r) => r.data))].sort();
  const ultima = datas.length ? datas[datas.length - 1]! : DATA_INICIAL;

  setState((prev) => ({
    ...prev,
    servicos,
    registros,
    avaliacoes,
    dias,
    filtros: {
      ...prev.filtros,
      dataFim: prev.filtros.dataFim === DATA_INICIAL ? ultima : prev.filtros.dataFim,
    },
    acessoRestrito: false,
    carregando: false,
    erro: null,
  }));
}

/** Carrega os dados uma única vez por sessão de navegador. */
export function hydrate() {
  if (carregado || typeof window === "undefined") return;
  carregado = true;
  void carregarDados();
}

/** Força uma nova leitura do banco (após lançamentos). */
export async function recarregar() {
  carregado = true;
  await carregarDados();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

const getSnapshot = () => state;

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function setFiltros(patch: Partial<Filtros>) {
  setState((prev) => ({ ...prev, filtros: { ...prev.filtros, ...patch } }));
}

export function setPerfil(perfil: Perfil, usuario: string) {
  setState((prev) => ({ ...prev, perfil, usuario }));
}
