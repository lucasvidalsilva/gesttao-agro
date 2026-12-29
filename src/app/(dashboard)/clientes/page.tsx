import type { Metadata } from "next";
import { buscarClientes } from "@/features/clientes/actions";
import ClientesPageClient from "./ClientesPageClient";

export const metadata: Metadata = {
  title: "Clientes | Gestão Agro",
  description: "Gerenciamento de clientes do sistema Gestão Agro",
};

export default async function ClientesPage({ searchParams }: { searchParams: Promise<{ cliente?: string }> }) {
  const [clientes, { cliente }] = await Promise.all([buscarClientes(), searchParams]);

  return (
    <ClientesPageClient
      key={cliente}
      clientes={clientes}
      // Pelo id, para o nome do cliente não ir parar no endereço.
      buscaInicial={clientes.find((c) => c.id === cliente)?.nome ?? ""}
    />
  );
}


