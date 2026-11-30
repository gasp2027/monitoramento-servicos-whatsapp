export type Situacao = "ativo" | "inativo";
export type Origem = "manual" | "planilha";
export type Perfil = "administrador" | "gestor" | "visualizador";

export interface Servico {
  id: string;
  nome: string;
  nomeReduzido: string;
  orgao: string;
  situacao: Situacao;
  inicioMonitoramento: string;
  ordem: number;
  observacao: string;
  criadoEm: string;
  atualizadoEm: string;
}

export interface Registro {
  id: string;
  data: string; // yyyy-mm-dd
  servicoId: string;
  quantidade: number;
  origem: Origem;
  criadoEm: string;
  criadoPor: string;
  alteradoEm: string | null;
  alteradoPor: string | null;
  observacao: string;
  situacao: "ativo" | "cancelado";
}

export interface Importacao {
  id: string;
  arquivo: string;
  dataHora: string;
  usuario: string;
  periodoInicio: string | null;
  periodoFim: string | null;
  linhasLidas: number;
  incluidos: number;
  atualizados: number;
  ignorados: number;
  erros: number;
  situacao: "concluida" | "concluida_com_erros" | "cancelada";
  observacoes: string;
}

export interface Auditoria {
  id: string;
  dataHora: string;
  usuario: string;
  perfil: Perfil;
  acao: string;
  entidade: string;
  referencia: string;
  valorAnterior: string;
  valorNovo: string;
  justificativa: string;
}

export interface Filtros {
  atalho: string;
  dataInicio: string;
  dataFim: string;
  orgao: string; // "todos" | nome do órgão
  servicoId: string; // "todos" | id
  situacaoServico: string; // "todas" | Situacao
  origem: string; // "todas" | Origem
}

export interface DiaMonitoramento {
  data: string;
  execucoesStatus: string;
  avaliacoesStatus: string;
  observacao: string;
  atualizadoEm: string;
}

export interface AppState {
  servicos: Servico[];
  registros: Registro[];
  avaliacoes: import("./avaliacoes").Avaliacao[];
  dias: DiaMonitoramento[];
  filtros: Filtros;
  usuario: string;
  perfil: Perfil;
  carregando: boolean;
  /** Visitante sem perfil: vê só dados agregados, sem texto de comentários. */
  acessoRestrito: boolean;
  erro: string | null;
}

export const DATA_INICIAL = "2026-08-03";
