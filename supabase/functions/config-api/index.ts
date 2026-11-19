// Edge Function: autenticação (e-mail autorizado + senha comum) e escrita de dados do painel.
// Toda gravação passa por aqui; o público só tem leitura (RLS).
import { createClient } from "npm:@supabase/supabase-js@2";
import bcrypt from "npm:bcryptjs@2.4.3";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-sessao",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const SESSAO_HORAS = 8;
const MAX_FALHAS = 5;
const BLOQUEIO_MIN = 15;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function sha256(t: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
const novoToken = () => {
  const a = new Uint8Array(32);
  crypto.getRandomValues(a);
  return [...a].map((x) => x.toString(16).padStart(2, "0")).join("");
};
const log = (email: string | null, acao: string, detalhe: unknown = {}) =>
  sb.from("config_log").insert({ email, acao, detalhe });

type Sessao = { email: string; administrador: boolean };

async function sessaoDe(req: Request): Promise<Sessao | null> {
  const token = req.headers.get("x-sessao");
  if (!token) return null;
  const { data } = await sb
    .from("config_sessoes")
    .select("email, administrador, expira_em")
    .eq("token_hash", await sha256(token))
    .maybeSingle();
  if (!data || new Date(data.expira_em) < new Date()) return null;
  // revalida o e-mail na lista a cada chamada (remoção/desativação vale na hora)
  const { data: em } = await sb.from("config_emails").select("ativo, administrador").eq("email", data.email).maybeSingle();
  if (!em || !em.ativo) return null;
  return { email: data.email, administrador: em.administrador };
}

async function bloqueado(chave: string) {
  const { data } = await sb.from("config_tentativas").select("falhas, bloqueado_ate").eq("chave", chave).maybeSingle();
  return !!data?.bloqueado_ate && new Date(data.bloqueado_ate) > new Date();
}
async function registrarFalha(chave: string) {
  const { data } = await sb.from("config_tentativas").select("falhas").eq("chave", chave).maybeSingle();
  const falhas = (data?.falhas ?? 0) + 1;
  const bloqueado_ate = falhas >= MAX_FALHAS ? new Date(Date.now() + BLOQUEIO_MIN * 60000).toISOString() : null;
  await sb.from("config_tentativas").upsert({
    chave,
    falhas: falhas >= MAX_FALHAS ? 0 : falhas,
    bloqueado_ate,
    atualizado_em: new Date().toISOString(),
  });
}
const limpaFalhas = (chave: string) => sb.from("config_tentativas").delete().eq("chave", chave);

const emailOk = (e: unknown): e is string =>
  typeof e === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim()) && e.length <= 200;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "Método não permitido" }, 405);

  let corpo: Record<string, unknown>;
  try {
    corpo = await req.json();
  } catch {
    return json({ erro: "Requisição inválida" }, 400);
  }
  const acao = String(corpo.acao ?? "");

  try {
    /* ---------------- login ---------------- */
    if (acao === "login") {
      const email = String(corpo.email ?? "").trim().toLowerCase();
      const senha = String(corpo.senha ?? "");
      const ip = (req.headers.get("x-forwarded-for") ?? "?").split(",")[0].trim();
      const kE = `email:${email}`;
      const kI = `ip:${ip}`;
      if ((await bloqueado(kE)) || (await bloqueado(kI))) {
        return json({ erro: `Muitas tentativas. Aguarde ${BLOQUEIO_MIN} minutos.` }, 429);
      }
      const { data: em } = await sb.from("config_emails").select("ativo, administrador").eq("email", email).maybeSingle();
      const { data: cfg } = await sb.from("config_senha").select("hash").eq("id", 1).maybeSingle();
      // compara sempre, para não revelar se o e-mail existe pelo tempo de resposta
      const senhaOk = cfg ? await bcrypt.compare(senha, cfg.hash) : false;
      if (!em || !em.ativo || !senhaOk) {
        await registrarFalha(kE);
        await registrarFalha(kI);
        await log(email || null, "login_falhou", { ip });
        return json({ erro: "E-mail ou senha inválidos." }, 401);
      }
      await limpaFalhas(kE);
      const token = novoToken();
      const expira = new Date(Date.now() + SESSAO_HORAS * 3600000).toISOString();
      await sb.from("config_sessoes").delete().lt("expira_em", new Date().toISOString());
      await sb.from("config_sessoes").insert({
        token_hash: await sha256(token),
        email,
        administrador: em.administrador,
        expira_em: expira,
      });
      await log(email, "login", { ip });
      return json({ token, expira_em: expira, email, administrador: em.administrador });
    }

    /* ---------------- ações autenticadas ---------------- */
    const s = await sessaoDe(req);
    if (!s) return json({ erro: "Sessão expirada. Entre novamente." }, 401);

    if (acao === "me") return json({ email: s.email, administrador: s.administrador });

    if (acao === "logout") {
      await sb.from("config_sessoes").delete().eq("token_hash", await sha256(req.headers.get("x-sessao")!));
      return json({ ok: true });
    }

    if (acao === "importar") {
      const p = corpo.payload as Record<string, unknown> | undefined;
      if (!p || typeof p !== "object") return json({ erro: "Dados ausentes." }, 400);
      const { data, error } = await sb.rpc("config_importar", { p, p_email: s.email });
      if (error) return json({ erro: "Falha ao gravar: " + error.message }, 400);
      if (p.registrar !== false) await log(s.email, "importacao", { arquivo: p.arquivo, ...data });
      return json({ ok: true, resultado: data });
    }

    if (acao === "sentimento_definir") {
      const id = String(corpo.id ?? "");
      const sent = String(corpo.sentimento ?? "");
      if (!["positivo", "neutro", "negativo", ""].includes(sent)) return json({ erro: "Valor inválido." }, 400);
      const { error } = await sb.from("avaliacoes").update({ sentimento: sent || null }).eq("id", id);
      if (error) return json({ erro: error.message }, 400);
      return json({ ok: true });
    }

    if (acao === "importacoes_listar") {
      const { data } = await sb.from("importacoes").select("*").order("quando", { ascending: false }).limit(50);
      return json({ itens: data ?? [] });
    }

    /* ---------------- somente administradores ---------------- */
    if (!s.administrador) return json({ erro: "Apenas administradores." }, 403);

    if (acao === "emails_listar") {
      const { data } = await sb.from("config_emails").select("*").order("email");
      return json({ itens: data ?? [] });
    }
    if (acao === "emails_adicionar") {
      const email = String(corpo.email ?? "").trim().toLowerCase();
      if (!emailOk(email)) return json({ erro: "E-mail inválido." }, 400);
      const { error } = await sb
        .from("config_emails")
        .upsert({ email, administrador: corpo.administrador === true, ativo: true });
      if (error) return json({ erro: error.message }, 400);
      await log(s.email, "email_adicionado", { email, administrador: corpo.administrador === true });
      return json({ ok: true });
    }
    if (acao === "emails_alterar") {
      const email = String(corpo.email ?? "").trim().toLowerCase();
      const patch: Record<string, boolean> = {};
      if (typeof corpo.ativo === "boolean") patch.ativo = corpo.ativo;
      if (typeof corpo.administrador === "boolean") patch.administrador = corpo.administrador;
      if (email === s.email && (patch.ativo === false || patch.administrador === false)) {
        return json({ erro: "Você não pode desativar nem rebaixar o próprio acesso." }, 400);
      }
      const { error } = await sb.from("config_emails").update(patch).eq("email", email);
      if (error) return json({ erro: error.message }, 400);
      if (patch.ativo === false || patch.administrador === false) await sb.from("config_sessoes").delete().eq("email", email);
      await log(s.email, "email_alterado", { email, ...patch });
      return json({ ok: true });
    }
    if (acao === "emails_remover") {
      const email = String(corpo.email ?? "").trim().toLowerCase();
      if (email === s.email) return json({ erro: "Você não pode remover o próprio acesso." }, 400);
      await sb.from("config_sessoes").delete().eq("email", email);
      await sb.from("config_emails").delete().eq("email", email);
      await log(s.email, "email_removido", { email });
      return json({ ok: true });
    }
    if (acao === "senha_trocar") {
      const nova = String(corpo.nova ?? "");
      if (nova.length < 10) return json({ erro: "A senha deve ter ao menos 10 caracteres." }, 400);
      await sb.from("config_senha").upsert({
        id: 1,
        hash: bcrypt.hashSync(nova, 10),
        alterada_em: new Date().toISOString(),
        alterada_por: s.email,
      });
      // derruba todas as sessões, exceto a atual
      const atual = await sha256(req.headers.get("x-sessao")!);
      await sb.from("config_sessoes").delete().neq("token_hash", atual);
      await log(s.email, "senha_trocada");
      return json({ ok: true });
    }
    if (acao === "log_listar") {
      const { data } = await sb.from("config_log").select("*").order("quando", { ascending: false }).limit(100);
      return json({ itens: data ?? [] });
    }

    return json({ erro: "Ação desconhecida." }, 400);
  } catch (e) {
    console.error(e);
    return json({ erro: "Erro interno." }, 500);
  }
});
