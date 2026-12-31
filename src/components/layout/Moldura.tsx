"use client";

import { useCallback, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Toaster } from "sonner";
import { Header } from "@/components/layout/Header";
import { Guia } from "@/components/layout/Guia";
import { passosDoGuia } from "@/components/layout/passosDoGuia";
import { Avisos } from "@/components/ui/Avisos";
import { concluirGuia } from "@/features/usuarios/guia";
import { Sidebar } from "@/components/layout/Sidebar";
import { COOKIE_TEMA, type Tema } from "@/lib/tema";

interface MolduraProps {
  userName: string;
  userRole: string;
  temaInicial: Tema;
  mostrarGuia: boolean;
  children: React.ReactNode;
}

export function Moldura({ userName, userRole, temaInicial, mostrarGuia, children }: MolduraProps) {
  const [menuAberto, setMenuAberto] = useState(false);
  const [tema, setTema] = useState(temaInicial);
  const [guiaAberto, setGuiaAberto] = useState(mostrarGuia);
  const router = useRouter();
  const naTelaDeProjetos = usePathname() === "/projetos";
  const passos = useMemo(() => passosDoGuia(userName, userRole), [userName, userRole]);
  const fecharMenu = useCallback(() => setMenuAberto(false), []);

  function reverGuia() {
    setMenuAberto(false);
    setGuiaAberto(true);
    // Sempre navega: a pessoa pode ter clicado em outra tela que ainda está abrindo.
    router.push("/projetos");
  }

  function encerrarGuia() {
    setGuiaAberto(false);
    setMenuAberto(false);
    void concluirGuia().catch(() => {});
  }

  function trocarTema(novo: Tema) {
    setTema(novo);
    document.documentElement.classList.remove("claro", "escuro");
    document.documentElement.classList.add(novo);
    document.cookie = `${COOKIE_TEMA}=${novo}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <>
      <Sidebar userRole={userRole} aberto={menuAberto} onFechar={fecharMenu} tema={tema} onTrocarTema={trocarTema} onReverGuia={reverGuia} />
      <Header userName={userName} userRole={userRole} menuAberto={menuAberto} onAbrirMenu={() => setMenuAberto(true)} />
      <main className="mt-16 min-h-[calc(100dvh-64px)] p-4 sm:p-6 lg:ml-[232px] lg:mt-[84px] lg:px-7 lg:pt-1">
        <div className="mx-auto max-w-[1500px] animate-fade-in">{children}</div>
      </main>
      {guiaAberto && naTelaDeProjetos && <Guia passos={passos} onMenu={setMenuAberto} onFim={encerrarGuia} />}
      <Avisos />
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
