import { Link, useRouterState } from "@tanstack/react-router";
import { BarChart3, CalendarDays, Menu, MessagesSquare, Settings, Star, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { hydrate, useAppState } from "@/lib/wa/store";

const NAV = [
  { to: "/", label: "Monitoramento", icon: BarChart3 },
  { to: "/registros-diarios", label: "Registros Diários", icon: CalendarDays },
  { to: "/avaliacoes", label: "Avaliações", icon: Star },
  { to: "/comentarios", label: "Comentários", icon: MessagesSquare },
  { to: "/configuracoes", label: "Configurações", icon: Settings },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const [aberto, setAberto] = useState(false);
  const { carregando } = useAppState();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    hydrate();
  }, []);

  useEffect(() => {
    setAberto(false);
  }, [pathname]);

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {aberto && (
        <button
          aria-label="Fechar menu"
          className="fixed inset-0 z-30 bg-foreground/40 lg:hidden print:hidden"
          onClick={() => setAberto(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-72 shrink-0 bg-sidebar text-sidebar-foreground transition-transform lg:static lg:translate-x-0 print:hidden ${
          aberto ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-full flex-col">
          <div className="mb-3 flex items-center gap-3 bg-primary px-5 py-2 text-primary-foreground">
            <Link
              to="/"
              aria-label="Governo de Goiás – voltar à página inicial do painel"
              title="Voltar à página inicial"
              onClick={() => setAberto(false)}
              className="block rounded-lg transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--ring)]"
            >
              <img src="/logo-goias.png" alt="Estado de Goiás" className="h-16 w-auto" />
            </Link>
            <button
              className="ml-auto lg:hidden"
              aria-label="Fechar menu lateral"
              onClick={() => setAberto(false)}
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-6">
            {NAV.map((item) => {
              const ativo = pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={ativo ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                    ativo
                      ? "bg-sidebar-primary text-sidebar-primary-foreground font-medium shadow-sm"
                      : "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                  }`}
                >
                  <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 bg-primary text-primary-foreground shadow-sm print:static print:bg-transparent print:text-foreground print:shadow-none">
          <div className="flex items-center gap-3 px-4 py-4 sm:px-6">
            <button
              className="rounded-lg p-2 hover:bg-primary-foreground/10 lg:hidden print:hidden"
              aria-label="Abrir menu lateral"
              onClick={() => setAberto(true)}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold sm:text-lg">
                PAINEL DE MONITORAMENTO DOS SERVIÇOS NO WHATSAPP
              </h1>
              <p className="truncate text-xs opacity-85 sm:text-sm">
                Acompanhamento da utilização e avaliação dos serviços públicos disponibilizados
                pelo WhatsApp
              </p>
            </div>
          </div>
        </header>


        <main className="flex-1 p-4 sm:p-6">
          {carregando ? (
            <p role="status" className="py-24 text-center text-sm text-muted-foreground">
              Carregando dados do painel…
            </p>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}

