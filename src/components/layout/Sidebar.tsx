"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FolderKanban, LayoutDashboard, Leaf, LogOut, Settings, User, UserCog, Users, X } from "lucide-react";
import { sair } from "@/features/sessao/actions";

const MENU = [
  { label: "Painel", href: "/dashboard", icon: LayoutDashboard },
  { label: "Projetos", href: "/projetos", icon: FolderKanban },
  { label: "Clientes", href: "/clientes", icon: Users },
];

const MENU_ADMIN = [
  { label: "Usuários", href: "/usuarios", icon: UserCog },
  { label: "Configurações", href: "/configuracoes", icon: Settings },
  { label: "Meu Perfil", href: "/perfil", icon: User },
];

/** Fixo no computador. No celular, abre por cima da tela. */
export function Sidebar({ userRole, aberto, onFechar }: { userRole: string; aberto: boolean; onFechar: () => void }) {
  const pathname = usePathname();
  const fechar = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!aberto) return;
    fechar.current?.focus();
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [aberto, onFechar]);

  const grupo = (titulo: string, itens: typeof MENU) => (
    <div className="mb-4">
      <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-text-tertiary">{titulo}</p>
      {itens.map(({ label, href, icon: Icon }) => {
        const ativo = pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            onClick={onFechar}
            aria-current={ativo ? "page" : undefined}
            className={`group flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-colors lg:py-2.5 ${
              ativo ? "bg-brand-50 text-brand-700" : "text-text-secondary hover:bg-surface-tertiary hover:text-text-primary"
            }`}
          >
            <Icon className={`h-[18px] w-[18px] shrink-0 ${ativo ? "text-brand-600" : "text-text-tertiary group-hover:text-text-secondary"}`} />
            {label}
            {ativo && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-brand-500" />}
          </Link>
        );
      })}
    </div>
  );

  return (
    <>
      {aberto && <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={onFechar} aria-hidden="true" />}
      <aside
        id="menu"
        className={`fixed left-0 top-0 z-50 flex h-dvh w-[260px] flex-col border-r border-border bg-surface duration-200 lg:visible lg:z-30 lg:translate-x-0 ${
          aberto ? "visible translate-x-0 transition-transform" : "invisible -translate-x-full transition-[transform,visibility]"
        }`}
      >
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-border px-6">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-500">
            <Leaf className="h-5 w-5 text-white" />
          </div>
          <div className="flex flex-1 flex-col">
            <span className="text-base font-bold tracking-tight text-text-primary">Gestão Agro</span>
            <span className="text-[10px] font-medium uppercase tracking-widest text-text-tertiary">Sistema</span>
          </div>
          <button ref={fechar} type="button" onClick={onFechar} aria-label="Fechar menu" className="-mr-3 p-2 text-text-secondary lg:hidden">
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          {grupo("Menu", MENU)}
          {userRole === "ADMIN" && grupo("Administração", MENU_ADMIN)}
        </nav>

        <div className="border-t border-border p-3">
          <button
            onClick={() => sair()}
            className="group flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium text-text-secondary transition-colors hover:bg-red-50 hover:text-red-600 lg:py-2"
          >
            <LogOut className="h-[18px] w-[18px] shrink-0 text-text-tertiary group-hover:text-red-500" />
            Sair
          </button>
        </div>
      </aside>
    </>
  );
}
