"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Kanban, LayoutDashboard, LogOut, Settings, User, UserCog, Users, X } from "lucide-react";
import { Sinal } from "@/components/layout/Marca";
import { sair } from "@/features/sessao/actions";
import type { Tema } from "@/lib/tema";

const MENU = [
  { label: "Painel", href: "/dashboard", icon: LayoutDashboard },
  { label: "Projetos", href: "/projetos", icon: Kanban },
  { label: "Clientes", href: "/clientes", icon: Users },
];

const MENU_ADMIN = [
  { label: "Usuários", href: "/usuarios", icon: UserCog },
  { label: "Configurações", href: "/configuracoes", icon: Settings },
  { label: "Meu Perfil", href: "/perfil", icon: User },
];

const TEMAS: { id: Tema; nome: string }[] = [
  { id: "claro", nome: "Claro" },
  { id: "escuro", nome: "Escuro" },
];

interface SidebarProps {
  userRole: string;
  aberto: boolean;
  onFechar: () => void;
  tema: Tema;
  onTrocarTema: (tema: Tema) => void;
}

/** Fixo no computador. No celular, abre por cima da tela. */
export function Sidebar({ userRole, aberto, onFechar, tema, onTrocarTema }: SidebarProps) {
  const pathname = usePathname();
  const fechar = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!aberto) return;
    fechar.current?.focus();
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [aberto, onFechar]);

  const lista = (itens: typeof MENU) =>
    itens.map(({ label, href, icon: Icon }) => {
      const ativo = pathname.startsWith(href);
      return (
        <Link
          key={href}
          href={href}
          onClick={onFechar}
          aria-current={ativo ? "page" : undefined}
          className={`flex min-h-[46px] items-center gap-3 rounded-xl px-3.5 text-[15px] transition-colors ${
            ativo ? "bg-white/10 font-semibold text-white" : "font-medium text-barra-texto hover:bg-white/5 hover:text-white"
          }`}
        >
          <Icon className={`h-5 w-5 shrink-0 ${ativo ? "text-acao" : ""}`} strokeWidth={1.7} />
          {label}
        </Link>
      );
    });

  return (
    <>
      {aberto && <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={onFechar} aria-hidden="true" />}
      <aside
        id="menu"
        className={`fixed left-0 top-0 z-50 flex h-dvh w-[260px] flex-col bg-barra px-4 pb-4 pt-6 text-barra-texto duration-200 lg:visible lg:z-30 lg:w-[232px] lg:translate-x-0 ${
          aberto ? "visible translate-x-0 transition-transform" : "invisible -translate-x-full transition-[transform,visibility]"
        }`}
      >
        <div className="flex shrink-0 items-center gap-3 px-2.5 pb-6">
          <Sinal className="h-[30px] w-[30px] shrink-0 text-acao" />
          <span className="flex-1 text-[19px] font-bold tracking-tight text-white">Gestão Agro</span>
          <button ref={fechar} type="button" onClick={onFechar} aria-label="Fechar menu" className="-mr-2 p-2.5 hover:text-white lg:hidden">
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Menu" className="flex-1 space-y-1 overflow-y-auto">
          {lista(MENU)}
          {userRole === "ADMIN" && (
            <>
              <hr className="mx-2.5 my-3.5 border-barra-linha" />
              {lista(MENU_ADMIN)}
            </>
          )}
        </nav>

        <div className="space-y-2 pt-3">
          <div role="group" aria-label="Fundo da tela" className="grid grid-cols-2 rounded-full bg-white/10 p-1">
            {TEMAS.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={tema === t.id}
                onClick={() => onTrocarTema(t.id)}
                className={`min-h-9 rounded-full text-sm font-semibold ${tema === t.id ? "bg-white text-acao-texto" : "hover:text-white"}`}
              >
                {t.nome}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => sair()}
            className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3.5 text-[15px] font-medium hover:bg-white/5 hover:text-white"
          >
            <LogOut className="h-5 w-5 shrink-0" strokeWidth={1.7} />
            Sair
          </button>
        </div>
      </aside>
    </>
  );
}
