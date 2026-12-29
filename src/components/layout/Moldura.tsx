"use client";

import { useCallback, useState } from "react";
import { Header } from "@/components/layout/Header";
import { Sidebar } from "@/components/layout/Sidebar";

export function Moldura({ userName, userRole, children }: { userName: string; userRole: string; children: React.ReactNode }) {
  const [menuAberto, setMenuAberto] = useState(false);
  const fecharMenu = useCallback(() => setMenuAberto(false), []);

  return (
    <>
      <Sidebar userRole={userRole} aberto={menuAberto} onFechar={fecharMenu} />
      <Header userName={userName} userRole={userRole} menuAberto={menuAberto} onAbrirMenu={() => setMenuAberto(true)} />
      <main className="mt-16 min-h-[calc(100dvh-64px)] p-4 sm:p-6 lg:ml-[260px]">
        <div className="animate-fade-in">{children}</div>
      </main>
    </>
  );
}
