import { DATA_INICIAL } from "./types.ts";

/** Período automático exclusivo da tela de Monitoramento. */
export function periodoPadraoMonitoramento(ultimaData: string | null) {
  return {
    atalho: "inicio",
    dataInicio: DATA_INICIAL,
    dataFim: ultimaData ?? DATA_INICIAL,
  };
}