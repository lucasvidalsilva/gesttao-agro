"use client";

import KanbanBoard from "@/components/kanban/KanbanBoard";
import type { Etapa } from "@prisma/client";
import type { ProjetoCard } from "@/types";

interface Cliente {
  id: string;
  nome: string;
  telefone: string | null;
}

interface Colaborador {
  id: string;
  name: string;
  email: string;
  role: string;
}

export default function ProjetosClient({
  projetos,
  etapas,
  clientes,
  colaboradores,
  selectedCollaboratorId,
  userRole,
}: {
  projetos: ProjetoCard[];
  etapas: Etapa[];
  clientes: Cliente[];
  colaboradores: Colaborador[];
  selectedCollaboratorId: string;
  userRole: string;
}) {
  return (
    <KanbanBoard 
      projetos={projetos}
      etapas={etapas}
      clientes={clientes} 
      colaboradores={colaboradores}
      selectedCollaboratorId={selectedCollaboratorId}
      userRole={userRole}
    />
  );
}
