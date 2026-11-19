import { useSyncExternalStore } from "react";
import { FUNCAO_URL } from "@/integrations/supabase/client";

export interface SessaoConfig {
  token: string;
  email: string;
  administrador: boolean;
  expiraEm: string;
}

const CHAVE = "wa-config-sessao";
let sessao: SessaoConfig | null = lerArmazenada();
const ouvintes = new Set<() => void>();

function lerArmazenada(): SessaoConfig | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(CHAVE) ?? "null") as SessaoConfig | null;
    return s && new Date(s.expiraEm) > new Date() ? s : null;
  } catch {
    return null;
  }
}
function definir(s: SessaoConfig | null) {
  sessao = s;
  try {
    if (s) sessionStorage.setItem(CHAVE, JSON.stringify(s));
    else sessionStorage.removeItem(CHAVE);
  } catch {
    /* sem armazenamento: a sessão vale só nesta aba aberta */
  }
  ouvintes.forEach((l) => l());
}

export function useSessaoConfig() {
  return useSyncExternalStore(
    (l) => {
      ouvintes.add(l);
      return () => ouvintes.delete(l);
    },
    () => sessao,
    () => null,
  );
}

export class ErroApi extends Error {
  constructor(
    mensagem: string,
    public status: number,
  ) {
    super(mensagem);
  }
}

export async function chamar<T = Record<string, unknown>>(acao: string, extra: Record<string, unknown> = {}): Promise<T> {
  const r = await fetch(FUNCAO_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(sessao ? { "x-sessao": sessao.token } : {}) },
    body: JSON.stringify({ acao, ...extra }),
  });
  const j = (await r.json().catch(() => ({}))) as T & { erro?: string };
  if (!r.ok) {
    if (r.status === 401 && acao !== "login") definir(null);
    throw new ErroApi(j.erro ?? "Falha na comunicação com o servidor.", r.status);
  }
  return j;
}

export async function entrar(email: string, senha: string) {
  const j = await chamar<{ token: string; email: string; administrador: boolean; expira_em: string }>("login", {
    email,
    senha,
  });
  definir({ token: j.token, email: j.email, administrador: j.administrador, expiraEm: j.expira_em });
}

export async function sair() {
  try {
    await chamar("logout");
  } catch {
    /* já expirada */
  }
  definir(null);
}
