import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { buscarTiposDocumento } from "@/features/configuracoes/actions";
import { buscarEtapas } from "@/features/etapas/actions";
import { ConfiguracoesClient } from "./ConfiguracoesClient";

export default async function ConfiguracoesPage() {
  const session = await auth();

  if (session?.user?.role !== "ADMIN") {
    redirect("/dashboard");
  }

  const [tiposDocumentos, etapas] = await Promise.all([buscarTiposDocumento(), buscarEtapas()]);

  return <ConfiguracoesClient initialTiposDocumentos={tiposDocumentos} etapas={etapas} />;
}


