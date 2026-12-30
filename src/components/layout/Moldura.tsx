"use client";

import { useCallback, useState } from "react";
import { Toaster } from "sonner";
import { Header } from "@/components/layout/Header";
import { Sidebar } from "@/components/layout/Sidebar";
import { COOKIE_TEMA, type Tema } from "@/lib/tema";

interface MolduraProps {
  userName: string;
  userRole: string;
  temaInicial: Tema;
  children: React.ReactNode;
}

export function Moldura({ userName, userRole, temaInicial, children }: MolduraProps) {
  const [menuAberto, setMenuAberto] = useState(false);
  const [tema, setTema] = useState(temaInicial);
  const fecharMenu = useCallback(() => setMenuAberto(false), []);

  function trocarTema(novo: Tema) {
    setTema(novo);
    document.documentElement.classList.remove("claro", "escuro");
    document.documentElement.classList.add(novo);
    document.cookie = `${COOKIE_TEMA}=${novo}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <>
      <Sidebar userRole={userRole} aberto={menuAberto} onFechar={fecharMenu} tema={tema} onTrocarTema={trocarTema} />
      <Header userName={userName} userRole={userRole} menuAberto={menuAberto} onAbrirMenu={() => setMenuAberto(true)} />
      <main className="mt-16 min-h-[calc(100dvh-64px)] p-4 sm:p-6 lg:ml-[232px] lg:mt-[84px] lg:px-7 lg:pt-1">
        <div className="mx-auto max-w-[1500px] animate-fade-in">{children}</div>
      </main>
      <Toaster
        position="top-right"
        theme={tema === "escuro" ? "dark" : "light"}
        toastOptions={{ style: { fontFamily: "inherit" } }}
        richColors
        closeButton
      />
    </>
  );
}
