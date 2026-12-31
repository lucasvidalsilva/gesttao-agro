'use client';

import { useState, useCallback, useEffect, useTransition } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import {
  DragDropContext,
  type DropResult,
} from '@hello-pangea/dnd';
import { KanbanColumn } from '@/components/kanban/KanbanColumn';
import { ProjetoDetailSheet } from '@/components/kanban/ProjetoDetailSheet';
import { CriarProjetoModal } from '@/components/kanban/modals/CriarProjetoModal';
import { EnviarDocumentosModal } from '@/components/kanban/modals/EnviarDocumentosModal';
import { TransicaoModal } from '@/components/kanban/modals/TransicaoModal';
import { avisarErro, tentar } from '@/components/ui/Avisos';
import { corDaEtapa, impedimento } from '@/lib/etapas';
import { moverCard, reordenarCards } from '@/features/projetos/actions';
import { toast } from 'sonner';
import { Loader2, Plus } from 'lucide-react';
import type { Etapa } from '@prisma/client';
import type { DocumentoFaltando, KanbanColumn as KanbanColumnType, ProjetoCard } from '@/types';

interface ClienteOption {
  id: string;
  nome: string;
  telefone: string | null;
}

interface ColaboradorOption {
  id: string;
  name: string;
  email: string;
  role: string;
}

type ProjetoParaMover = { id: string; nome: string; clienteId: string; etapaId: string; valorProjeto: number | null };

interface ActiveModal {
  projeto: ProjetoParaMover;
  destino: Etapa;
  /** Chegou ao pagamento sem passar pela liberação. */
  pedeValores: boolean;
}

interface EnvioPendente {
  projeto: ProjetoParaMover;
  documentos: DocumentoFaltando[];
  /** Para onde o projeto ia. Vazio logo depois de criar. */
  destino?: Etapa;
}

interface KanbanBoardProps {
  projetos: ProjetoCard[];
  etapas: Etapa[];
  clientes: ClienteOption[];
  colaboradores: ColaboradorOption[];
  selectedCollaboratorId: string;
  userRole: string;
}

function buildColumns(projetos: ProjetoCard[], etapas: Etapa[]): KanbanColumnType[] {
  return etapas.map((col) => ({
    ...col,
    projetos: projetos
      .filter((p) => p.etapaId === col.id)
      .sort((a, b) => a.posicao - b.posicao),
  }));
}

export function KanbanBoard({ 
  projetos,
  etapas,
  clientes,
  colaboradores,
  selectedCollaboratorId,
  userRole
}: KanbanBoardProps) {
  const router = useRouter();
  const podeEscrever = userRole !== 'VISUALIZADOR';
  const [filtrando, filtrar] = useTransition();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [columns, setColumns] = useState<KanbanColumnType[]>(() =>
    buildColumns(projetos, etapas)
  );

  const handleCollaboratorChange = useCallback(
    (collaboratorId: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (collaboratorId) {
        params.set('collaboratorId', collaboratorId);
      } else {
        params.delete('collaboratorId');
      }
      filtrar(() => router.push(`${pathname}?${params.toString()}`));
    },
    [router, pathname, searchParams]
  );
  const [etapaEscolhida, setEtapaEscolhida] = useState<string | null>(null);
  const etapaNoCelular =
    columns.find((c) => c.id === etapaEscolhida) ?? columns.find((c) => c.projetos.length > 0) ?? columns[0];
  const [activeModal, setActiveModal] = useState<ActiveModal | null>(null);
  const [showCriarModal, setShowCriarModal] = useState(false);
  const [envio, setEnvio] = useState<EnvioPendente | null>(null);

  useEffect(() => {
    setColumns(buildColumns(projetos, etapas));
  }, [projetos, etapas]);

  // O projeto aberto fica no endereço: dá para voltar, atualizar e mandar o link.
  const projetoAberto = searchParams.get('projeto');

  const abrirProjeto = useCallback(
    (projetoId: string | null) => {
      const params = new URLSearchParams(window.location.search);
      if (projetoId) params.set('projeto', projetoId);
      else params.delete('projeto');
      const url = params.size ? `${pathname}?${params}` : pathname;
      if (projetoId) window.history.pushState(null, '', url);
      else window.history.replaceState(null, '', url);
    },
    [pathname]
  );
  const fecharProjeto = useCallback(() => abrirProjeto(null), [abrirProjeto]);

  /** Pede o que a etapa precisa, ou move direto. */
  const avancar = useCallback(
    async (projeto: ProjetoParaMover, destino: Etapa) => {
      if (destino.tipo !== 'COMUM') {
        setActiveModal({ projeto, destino, pedeValores: projeto.valorProjeto === null });
        return;
      }

      // Sem formulário: mostra a mudança na hora e volta atrás se o servidor recusar.
      setColumns((prev) => {
        const card = prev.flatMap((c) => c.projetos).find((p) => p.id === projeto.id);
        return prev.map((col) => {
          const outros = col.projetos.filter((p) => p.id !== projeto.id);
          return { ...col, projetos: card && col.id === destino.id ? [...outros, { ...card, etapaId: destino.id }] : outros };
        });
      });
      const r = await tentar(moverCard(projeto.id, destino.id));
      if (r.success) {
        toast.success(`Projeto movido para "${destino.nome}"`);
        return;
      }
      setColumns(buildColumns(projetos, etapas));
      if (r.data?.faltam) setEnvio({ projeto, documentos: r.data.faltam, destino });
      else avisarErro('O projeto não mudou de etapa', r.error);
    },
    [etapas, projetos]
  );

  const mudarEtapa = useCallback(
    async (projeto: ProjetoParaMover, etapaId: string) => {
      const origem = etapas.find((e) => e.id === projeto.etapaId);
      const destino = etapas.find((e) => e.id === etapaId);
      if (!origem || !destino) {
        avisarErro('As etapas do quadro mudaram', 'O administrador alterou as etapas agora há pouco. Atualize para ver o quadro novo.', {
          rotulo: 'Atualizar',
          aoClicar: () => window.location.reload(),
        });
        return;
      }
      const motivo = impedimento(origem, destino);
      if (motivo) {
        avisarErro('Este projeto não pode ir para lá', motivo, { rotulo: 'Abrir projeto', aoClicar: () => abrirProjeto(projeto.id) });
        return;
      }

      // Falta documento: abre o envio antes de pedir qualquer outra coisa.
      const documentos = projetos.find((p) => p.id === projeto.id)?.faltam ?? [];
      if (documentos.length > 0 && destino.tipo !== 'ENCERRAMENTO') {
        setEnvio({ projeto, documentos, destino });
        return;
      }
      await avancar(projeto, destino);
    },
    [etapas, projetos, avancar, abrirProjeto]
  );

  const handleDragEnd = useCallback(
    async (result: DropResult) => {
      const { source, destination, draggableId } = result;

      if (!destination) return;

      const fromStatus = source.droppableId;
      const toStatus = destination.droppableId;

      if (fromStatus === toStatus && source.index === destination.index) {
        return;
      }

      // Reorder within the same column
      if (fromStatus === toStatus) {
        setColumns((prev) => {
          const newColumns = prev.map((col) => {
            if (col.id !== fromStatus) return col;
            const items = [...col.projetos];
            const [moved] = items.splice(source.index, 1);
            items.splice(destination.index, 0, moved);
            return { ...col, projetos: items };
          });
          return newColumns;
        });

        const column = columns.find((c) => c.id === fromStatus);
        if (!column) return;

        const items = [...column.projetos];
        const [moved] = items.splice(source.index, 1);
        items.splice(destination.index, 0, moved);

        const updates = items.map((item, idx) => ({
          id: item.id,
          posicao: idx,
        }));

        const result = await tentar(reordenarCards(updates));
        if (!result.success) {
          avisarErro('A ordem não foi salva', result.error);
          setColumns(buildColumns(projetos, etapas));
        }
        return;
      }

      const projeto = projetos.find((p) => p.id === draggableId);
      if (projeto) await mudarEtapa(projeto, toStatus);
    },
    [columns, projetos, etapas, mudarEtapa]
  );

  const handleModalClose = useCallback(() => {
    setActiveModal(null);
  }, []);

  const handleModalSubmit = useCallback(
    async (formData: FormData) => {
      if (!activeModal) return;

      const { projeto, destino } = activeModal;
      const result = await tentar(moverCard(projeto.id, destino.id, formData));

      if (result.success) {
        toast.success(`Projeto movido para "${destino.nome}"`);
        setActiveModal(null);
      } else if (result.data?.faltam) {
        setActiveModal(null);
        setEnvio({ projeto, documentos: result.data.faltam, destino });
      } else {
        return result.error;
      }
    },
    [activeModal]
  );

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[28px] leading-tight font-semibold tracking-tight text-text-primary">Projetos</h1>
          <p className="mt-1 text-sm text-text-tertiary">
            Gerencie o fluxo dos seus projetos de crédito rural
          </p>
        </div>
        
        <div className="flex flex-wrap items-center gap-3">
          {/* Admin Collaborator Filter */}
          {userRole === "ADMIN" && colaboradores && colaboradores.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-text-secondary">Responsável:</span>
              <select
                value={selectedCollaboratorId}
                onChange={(e) => handleCollaboratorChange(e.target.value)}
                className="h-10 rounded-xl border border-border bg-surface px-3 text-sm text-text-primary transition-all duration-200 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
              >
                <option value="">Todos os Colaboradores</option>
                {colaboradores.map((colab) => (
                  <option key={colab.id} value={colab.id}>
                    {colab.name}
                  </option>
                ))}
              </select>
              {filtrando && <Loader2 aria-label="Carregando" className="h-4 w-4 animate-spin text-text-tertiary" />}
            </div>
          )}

          {podeEscrever && <button
            type="button"
            data-guia="novo-projeto"
            onClick={() => setShowCriarModal(true)}
            className="flex h-10 items-center gap-2 rounded-full bg-acao px-5 text-sm font-medium text-acao-texto transition-all duration-200 hover:bg-acao-forte active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            Novo Projeto
          </button>}
        </div>
      </div>

      {/* Board */}
      <div role="group" aria-label="Etapa" className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-2 md:hidden">
        {columns.map((c) => {
          const cor = corDaEtapa(c.cor);
          const ativa = c.id === etapaNoCelular?.id;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={ativa}
              onClick={() => setEtapaEscolhida(c.id)}
              className={`flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium ${
                ativa ? `${cor.fundo} ${cor.borda} ${cor.texto}` : 'border-border bg-surface text-text-secondary'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${cor.ponto}`} />
              {c.nome} <span className="font-bold">{c.projetos.length}</span>
            </button>
          );
        })}
      </div>

      <DragDropContext onDragEnd={handleDragEnd}>
        <div data-guia="quadro" className={`flex gap-4 overflow-x-auto pb-4 transition-opacity ${filtrando ? 'opacity-50' : ''}`}>
          {columns.map((column) => (
            <KanbanColumn
              key={column.id}
              column={column}
              onCardClick={abrirProjeto}
              podeMover={podeEscrever}
              visivelNoCelular={column.id === etapaNoCelular?.id}
            />
          ))}
        </div>
      </DragDropContext>

      {projetoAberto && (
        <ProjetoDetailSheet
          key={projetoAberto}
          projetoId={projetoAberto}
          etapas={etapas}
          podeEnviar={podeEscrever}
          onMover={(projeto, etapaId) => {
            fecharProjeto();
            void mudarEtapa(projeto, etapaId);
          }}
          onClose={fecharProjeto}
        />
      )}

      {showCriarModal && (
        <CriarProjetoModal
          onClose={() => setShowCriarModal(false)}
          onSuccess={(projeto, documentos) => {
            setShowCriarModal(false);
            if (documentos.length > 0) setEnvio({ projeto, documentos });
          }}
          clientes={clientes}
        />
      )}

      {envio && (
        <EnviarDocumentosModal
          projeto={envio.projeto}
          documentos={envio.documentos}
          destino={envio.destino?.nome}
          onEnviado={() => router.refresh()}
          onFechar={() => setEnvio(null)}
          onContinuar={() => {
            setEnvio(null);
            if (envio.destino) void avancar(envio.projeto, envio.destino);
          }}
        />
      )}

      {activeModal && <TransicaoModal transicao={activeModal} onFechar={handleModalClose} onConfirmar={handleModalSubmit} />}
    </div>
  );
}

export default KanbanBoard;
