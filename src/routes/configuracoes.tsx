import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { KeyRound, LogIn, LogOut, ShieldCheck, Trash2, Upload, UserPlus } from "lucide-react";
import { entrar, sair, useSessaoConfig, chamar } from "@/lib/wa/config-api";
import { AtualizacaoDiaria } from "@/components/wa/AtualizacaoDiaria";

export const Route = createFileRoute("/configuracoes")({
  component: Configuracoes,
});

const campo = "mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm";
const botao =
  "inline-flex items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50";

function Login() {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    try {
      await entrar(email, senha);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível entrar.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="mx-auto max-w-md rounded-md border bg-card p-6 shadow-sm">
      <p className="text-sm font-semibold text-[var(--ring)]">Acesso restrito</p>
      <h2 className="mt-1 text-2xl font-bold">Configurações</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        O painel é de consulta livre. Esta área, usada para atualizar os dados e gerenciar acessos, exige e-mail
        autorizado e a senha comum.
      </p>
      <form className="mt-5 space-y-3" onSubmit={enviar}>
        <label className="block text-sm">
          <span className="text-muted-foreground">E-mail</span>
          <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className={campo} />
        </label>
        <label className="block text-sm">
          <span className="text-muted-foreground">Senha</span>
          <input type="password" required autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} className={campo} />
        </label>
        <button type="submit" disabled={ocupado} className={`${botao} w-full`}>
          <LogIn className="h-4 w-4" aria-hidden="true" />
          {ocupado ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </div>
  );
}

interface EmailItem {
  email: string;
  administrador: boolean;
  ativo: boolean;
}

function Emails({ meuEmail }: { meuEmail: string }) {
  const [itens, setItens] = useState<EmailItem[] | null>(null);
  const [novo, setNovo] = useState("");
  const [admin, setAdmin] = useState(false);

  async function carregar() {
    try {
      setItens((await chamar<{ itens: EmailItem[] }>("emails_listar")).itens);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao carregar.");
    }
  }
  useEffect(() => {
    void carregar();
  }, []);

  async function executar(acao: string, extra: Record<string, unknown>, ok: string) {
    try {
      await chamar(acao, extra);
      toast.success(ok);
      await carregar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro.");
    }
  }

  return (
    <section className="rounded-md border bg-card p-5">
      <h3 className="text-lg font-semibold">E-mails autorizados</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Quem está nesta lista entra com o próprio e-mail e a senha comum. Remover ou desativar derruba a sessão na hora.
      </p>
      <form
        className="mt-4 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void executar("emails_adicionar", { email: novo, administrador: admin }, "E-mail adicionado.").then(() => setNovo(""));
        }}
      >
        <label className="min-w-64 flex-1 text-sm">
          <span className="text-muted-foreground">Novo e-mail</span>
          <input type="email" required value={novo} onChange={(e) => setNovo(e.target.value)} className={campo} />
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" checked={admin} onChange={(e) => setAdmin(e.target.checked)} />
          Administrador
        </label>
        <button type="submit" className={botao}>
          <UserPlus className="h-4 w-4" aria-hidden="true" /> Adicionar
        </button>
      </form>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="py-2 pr-3 font-medium">E-mail</th>
              <th className="py-2 pr-3 font-medium">Perfil</th>
              <th className="py-2 pr-3 font-medium">Situação</th>
              <th className="py-2" />
            </tr>
          </thead>
          <tbody>
            {(itens ?? []).map((i) => (
              <tr key={i.email} className="border-b last:border-0">
                <td className="py-2 pr-3">{i.email}{i.email === meuEmail && <span className="ml-2 text-xs text-muted-foreground">(você)</span>}</td>
                <td className="py-2 pr-3">{i.administrador ? "Administrador" : "Atualização"}</td>
                <td className="py-2 pr-3">{i.ativo ? "Ativo" : "Desativado"}</td>
                <td className="space-x-2 py-2 text-right">
                  <button
                    className="rounded border px-2 py-1 text-xs hover:bg-accent disabled:opacity-40"
                    disabled={i.email === meuEmail}
                    onClick={() => void executar("emails_alterar", { email: i.email, administrador: !i.administrador }, "Perfil alterado.")}
                  >
                    {i.administrador ? "Rebaixar" : "Tornar administrador"}
                  </button>
                  <button
                    className="rounded border px-2 py-1 text-xs hover:bg-accent disabled:opacity-40"
                    disabled={i.email === meuEmail}
                    onClick={() => void executar("emails_alterar", { email: i.email, ativo: !i.ativo }, "Situação alterada.")}
                  >
                    {i.ativo ? "Desativar" : "Reativar"}
                  </button>
                  <button
                    aria-label={`Remover ${i.email}`}
                    className="rounded border px-2 py-1 text-xs text-destructive hover:bg-accent disabled:opacity-40"
                    disabled={i.email === meuEmail}
                    onClick={() => {
                      if (confirm(`Remover ${i.email} da lista?`)) void executar("emails_remover", { email: i.email }, "E-mail removido.");
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function TrocarSenha() {
  const [nova, setNova] = useState("");
  const [conf, setConf] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (nova !== conf) return toast.error("A confirmação não confere.");
    setOcupado(true);
    try {
      await chamar("senha_trocar", { nova });
      toast.success("Senha comum alterada. As outras sessões foram encerradas.");
      setNova("");
      setConf("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="rounded-md border bg-card p-5">
      <h3 className="text-lg font-semibold">Senha comum</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Vale para todos os e-mails da lista. Ao trocar, todas as outras pessoas precisam entrar de novo. Mínimo de 10
        caracteres.
      </p>
      <form className="mt-4 grid max-w-xl gap-3 sm:grid-cols-2" onSubmit={enviar}>
        <label className="text-sm">
          <span className="text-muted-foreground">Nova senha</span>
          <input type="password" required minLength={10} autoComplete="new-password" value={nova} onChange={(e) => setNova(e.target.value)} className={campo} />
        </label>
        <label className="text-sm">
          <span className="text-muted-foreground">Confirmar</span>
          <input type="password" required minLength={10} autoComplete="new-password" value={conf} onChange={(e) => setConf(e.target.value)} className={campo} />
        </label>
        <div className="sm:col-span-2">
          <button type="submit" disabled={ocupado} className={botao}>
            <KeyRound className="h-4 w-4" aria-hidden="true" /> Trocar senha
          </button>
        </div>
      </form>
    </section>
  );
}

interface LinhaHistorico {
  id: string;
  quando: string;
  email: string;
  arquivo: string;
  datas: string[];
  resumo: Record<string, number>;
}

function Historico() {
  const [itens, setItens] = useState<LinhaHistorico[] | null>(null);
  useEffect(() => {
    void chamar<{ itens: LinhaHistorico[] }>("importacoes_listar")
      .then((r) => setItens(r.itens))
      .catch(() => setItens([]));
  }, []);
  return (
    <section className="rounded-md border bg-card p-5">
      <h3 className="text-lg font-semibold">Atualizações realizadas</h3>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="py-2 pr-3 font-medium">Quando</th>
              <th className="py-2 pr-3 font-medium">Quem</th>
              <th className="py-2 pr-3 font-medium">Dias</th>
              <th className="py-2 pr-3 text-right font-medium">Execuções novas</th>
              <th className="py-2 text-right font-medium">Avaliações novas</th>
            </tr>
          </thead>
          <tbody>
            {(itens ?? []).map((i) => (
              <tr key={i.id} className="border-b last:border-0">
                <td className="py-2 pr-3">{new Date(i.quando).toLocaleString("pt-BR")}</td>
                <td className="py-2 pr-3">{i.email}</td>
                <td className="py-2 pr-3">{i.datas.map((d) => d.split("-").reverse().join("/")).join(", ")}</td>
                <td className="py-2 pr-3 text-right">{i.resumo.execucoes_novas ?? 0}</td>
                <td className="py-2 text-right">{i.resumo.avaliacoes_novas ?? 0}</td>
              </tr>
            ))}
            {itens && itens.length === 0 && (
              <tr>
                <td colSpan={5} className="py-3 text-muted-foreground">Nenhuma atualização registrada ainda.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Configuracoes() {
  const sessao = useSessaoConfig();
  const [aba, setAba] = useState<"dados" | "acessos">("dados");

  if (!sessao) return <Login />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-card p-4">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-5 w-5 text-[var(--sent-pos)]" aria-hidden="true" />
          <div>
            <p className="text-sm font-medium">{sessao.email}</p>
            <p className="text-xs text-muted-foreground">
              {sessao.administrador ? "Administrador" : "Atualização de dados"} · sessão até{" "}
              {new Date(sessao.expiraEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
            </p>
          </div>
        </div>
        <button onClick={() => void sair()} className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-accent">
          <LogOut className="h-4 w-4" aria-hidden="true" /> Sair
        </button>
      </div>

      {sessao.administrador && (
        <div className="flex gap-2" role="tablist">
          {(
            [
              ["dados", "Atualização diária", Upload],
              ["acessos", "Acessos e senha", KeyRound],
            ] as const
          ).map(([id, rotulo, Icone]) => (
            <button
              key={id}
              role="tab"
              aria-selected={aba === id}
              onClick={() => setAba(id)}
              className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm ${aba === id ? "bg-primary text-primary-foreground" : "border hover:bg-accent"}`}
            >
              <Icone className="h-4 w-4" aria-hidden="true" /> {rotulo}
            </button>
          ))}
        </div>
      )}

      {aba === "dados" || !sessao.administrador ? (
        <>
          <AtualizacaoDiaria />
          <Historico />
        </>
      ) : (
        <>
          <Emails meuEmail={sessao.email} />
          <TrocarSenha />
        </>
      )}
    </div>
  );
}
