/** Base de avaliações (planilhas oficiais de 03 a 25/08/2026).
 *  Somente linhas válidas: nota na coluna W, canal WhatsApp e serviço preenchido (AP). */

export type Sentimento = "positivo" | "neutro" | "negativo";

export interface Avaliacao {
  id?: string;
  data: string;
  servico: string;
  notaCanal: number | null;
  notaServico: number | null;
  canalMelhorar: boolean[];
  canalPorque: boolean[];
  canalGostou: boolean[];
  servicoMelhorar: boolean[];
  servicoPorque: boolean[];
  servicoGostou: boolean[];
  canal: string;
  comentario: string;
  /** Preenchido só na consulta pública, quando o texto do comentário não é enviado. */
  comentarioValido?: boolean;
  sentimento: Sentimento | "";
}

/** Exclui apenas registros de teste da análise, sem alterar a avaliação original. */
export function comentarioValidoParaAnalise(
  avaliacao: Pick<Avaliacao, "comentario" | "comentarioValido">,
): boolean {
  if (avaliacao.comentarioValido !== undefined) return avaliacao.comentarioValido;
  const comentario = avaliacao.comentario.trim();
  return comentario !== "" && !/^teste/i.test(comentario);
}

export const CANAIS = ["WhatsApp"] as const;

export const CRITERIOS_CANAL = [
  "Navegação",
  "Clareza nas informações",
  "Disponibilidade do serviço",
  "Segurança da informação",
];

export const CRITERIOS_SERVICO = [
  "Navegação",
  "Simplicidade da prestação do serviço",
  "Entrega do serviço",
];

/** Os dados de avaliações agora vêm do banco (ver src/lib/wa/store.ts). */
