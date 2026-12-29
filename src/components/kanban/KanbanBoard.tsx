'use client';

import { useState, useCallback, useEffect, useMemo } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import {
  DragDropContext,
  type DropResult,
} from '@hello-pangea/dnd';
import { KanbanColumn } from '@/components/kanban/KanbanColumn';
import { ProjetoDetailSheet } from '@/components/kanban/ProjetoDetailSheet';
import { CriarProjetoModal } from '@/components/kanban/modals/CriarProjetoModal';
import { UploadDocumentosPendentesModal } from '@/components/kanban/modals/UploadDocumentosPendentesModal';
import { corDaEtapa, impedimento, MOTIVOS_ENCERRAMENTO } from '@/lib/etapas';
import { moverCard, reordenarCards } from '@/features/projetos/actions';
import { toast } from 'sonner';
import { Plus } from 'lucide-react';
import type { Etapa } from '@prisma/client';
import type { KanbanColumn as KanbanColumnType, ProjetoCard } from '@/types';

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

interface ActiveModal {
  projetoId: string;
  destino: Etapa;
  /** Chegou ao pagamento sem passar pela liberação. */
  pedeValores: boolean;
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
      router.push(`${pathname}?${params.toString()}`);
    },
    [router, pathname, searchParams]
  );
  const [etapaEscolhida, setEtapaEscolhida] = useState<string | null>(null);
  const etapaNoCelular =
    columns.find((c) => c.id === etapaEscolhida) ?? columns.find((c) => c.projetos.length > 0) ?? columns[0];
  const [activeModal, setActiveModal] = useState<ActiveModal | null>(null);
  const [showCriarModal, setShowCriarModal] = useState(false);
  const [missingDocsModalData, setMissingDocsModalData] = useState<{
    clienteId: string;
    documentosPendentes: any[];
  } | null>(null);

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

  const mudarEtapa = useCallback(
    async (projeto: { id: string; etapaId: string; valorProjeto: number | null }, etapaId: string) => {
      const origem = etapas.find((e) => e.id === projeto.etapaId);
      const destino = etapas.find((e) => e.id === etapaId);
      if (!origem || !destino) {
        toast.error('As etapas mudaram. Atualize a página.');
        return;
      }
      const motivo = impedimento(origem, destino);
      if (motivo) {
        toast.error(motivo);
        return;
      }

      if (destino.tipo !== 'COMUM') {
        setActiveModal({ projetoId: projeto.id, destino, pedeValores: projeto.valorProjeto === null });
        return;
      }

      // Sem formulário: mostra a mudança na hora e volta atrás se o servidor recusar.
      setColumns((prev) => {
        const card = prev.flatMap((c) => c.projetos).find((p) => p.id === projeto.id);
        return prev.map((col) => {
          const outros = col.projetos.filter((p) => p.id !== projeto.id);
          return { ...col, projetos: card && col.id === etapaId ? [...outros, { ...card, etapaId }] : outros };
        });
      });
      const r = await moverCard(projeto.id, etapaId).catch(() => ({ success: false, error: undefined }));
      if (r.success) {
        toast.success(`Projeto movido para "${destino.nome}"`);
      } else {
        toast.error(r.error ?? 'Erro ao mover projeto');
        setColumns(buildColumns(projetos, etapas));
      }
    },
    [etapas, projetos]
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

        const result = await reordenarCards(updates);
        if (!result.success) {
          toast.error(result.error ?? 'Erro ao reordenar projetos');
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

      const result = await moverCard(activeModal.projetoId, activeModal.destino.id, formData).catch(() => ({
        success: false,
        error: 'Sem resposta do servidor. Confira o projeto antes de repetir.',
      }));

      if (result.success) {
        toast.success(`Projeto movido para "${activeModal.destino.nome}"`);
        setActiveModal(null);
      } else {
        toast.error(result.error ?? 'Erro ao mover projeto');
      }
    },
    [activeModal]
  );

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Projetos</h1>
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
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowCriarModal(true)}
            className="flex h-10 items-center gap-2 rounded-xl bg-brand-600 px-5 text-sm font-medium text-white shadow-sm transition-all duration-200 hover:bg-brand-700 hover:shadow-md active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            Novo Projeto
          </button>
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
        <div className="flex gap-4 overflow-x-auto pb-4">
          {columns.map((column) => (
            <KanbanColumn
              key={column.id}
              column={column}
              onCardClick={abrirProjeto}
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
          podeEnviar={userRole !== 'VISUALIZADOR'}
          onMover={(projeto, etapaId) => {
            fecharProjeto();
            void mudarEtapa(projeto, etapaId);
          }}
          onClose={fecharProjeto}
        />
      )}

      {/* Create Project Modal */}
      <CriarProjetoModal
        isOpen={showCriarModal}
        onClose={() => setShowCriarModal(false)}
        onSuccess={(data) => {
          if (data.missingDocuments && data.missingDocuments.length > 0 && data.clienteId) {
            setMissingDocsModalData({
              clienteId: data.clienteId,
              documentosPendentes: data.missingDocuments,
            });
          }
        }}
        clientes={clientes}
      />

      {/* Upload Pendentes Modal */}
      {missingDocsModalData && (
        <UploadDocumentosPendentesModal
          isOpen={true}
          onClose={() => setMissingDocsModalData(null)}
          clienteId={missingDocsModalData.clienteId}
          documentosPendentes={missingDocsModalData.documentosPendentes}
          onUploadSuccess={() => {
            router.refresh();
          }}
        />
      )}

      {/* Transition Modal */}
      {activeModal && (
        <TransicaoModalWrapper
          activeModal={activeModal}
          onClose={handleModalClose}
          onSubmit={handleModalSubmit}
        />
      )}
    </div>
  );
}

/* ─── Transition Modal Wrapper ─────────────────────────────── */

interface TransicaoModalWrapperProps {
  activeModal: ActiveModal;
  onClose: () => void;
  onSubmit: (formData: FormData) => Promise<void>;
}

function TransicaoModalWrapper({
  activeModal,
  onClose,
  onSubmit,
}: TransicaoModalWrapperProps) {
  const [loading, setLoading] = useState(false);

  const config = useMemo(() => getTransicaoConfig(activeModal), [activeModal]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    const formData = new FormData(e.currentTarget);
    await onSubmit(formData);
    setLoading(false);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-lg mx-4 animate-in fade-in zoom-in-95 duration-200">
        <div className="janela rounded-2xl border border-white/20 bg-white/95 backdrop-blur-xl shadow-2xl">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
            <div className="flex items-center gap-3">
              <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${config.iconBg}`}>
                <config.Icon className={`h-5 w-5 ${config.iconColor}`} />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-text-primary">
                  {config.title}
                </h2>
                <p className="text-sm text-text-tertiary">
                  {config.description}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-text-tertiary transition-colors hover:bg-gray-100 hover:text-text-primary"
              aria-label="Fechar"
            >
              <XIcon className="h-4 w-4" />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="px-6 py-5 space-y-5">
            {config.fields.map((field) => (
              <div key={field.name} className="space-y-1.5">
                <label
                  htmlFor={`transicao-${field.name}`}
                  className="block text-sm font-medium text-text-primary"
                >
                  {field.label}{' '}
                  {field.required && <span className="text-red-500">*</span>}
                </label>
                {field.type === 'textarea' ? (
                  <textarea
                    id={`transicao-${field.name}`}
                    name={field.name}
                    placeholder={field.placeholder}
                    required={field.required}
                    rows={3}
                    className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-text-primary placeholder:text-text-tertiary transition-all duration-200 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100 resize-none"
                    disabled={loading}
                  />
                ) : field.type === 'select' ? (
                  <select
                    id={`transicao-${field.name}`}
                    name={field.name}
                    required={field.required}
                    defaultValue=""
                    className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-text-primary focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                    disabled={loading}
                  >
                    <option value="" disabled>{field.placeholder}</option>
                    {Object.entries(MOTIVOS_ENCERRAMENTO).map(([id, nome]) => (
                      <option key={id} value={id}>{nome}</option>
                    ))}
                  </select>
                ) : field.type === 'number' ? (
                  <input
                    id={`transicao-${field.name}`}
                    type="number"
                    name={field.name}
                    step="0.01"
                    min="0"
                    placeholder={field.placeholder}
                    required={field.required}
                    className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-text-primary placeholder:text-text-tertiary transition-all duration-200 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                    disabled={loading}
                  />
                ) : field.type === 'checkbox' ? (
                  <div className="flex items-center gap-2">
                    <input
                      id={`transicao-${field.name}`}
                      type="checkbox"
                      name={field.name}
                      value="true"
                      required={field.required}
                      className="h-4 w-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
                      disabled={loading}
                    />
                    <span className="text-sm text-text-secondary">
                      {field.placeholder}
                    </span>
                  </div>
                ) : (
                  <input
                    id={`transicao-${field.name}`}
                    type={field.type}
                    name={field.name}
                    placeholder={field.placeholder}
                    required={field.required}
                    className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-text-primary placeholder:text-text-tertiary transition-all duration-200 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                    disabled={loading}
                  />
                )}
              </div>
            ))}

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="h-10 rounded-lg border border-gray-200 bg-white px-5 text-sm font-medium text-text-secondary transition-all duration-200 hover:bg-gray-50 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex h-10 items-center gap-2 rounded-lg bg-brand-600 px-5 text-sm font-medium text-white shadow-sm transition-all duration-200 hover:bg-brand-700 disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <LoaderIcon className="h-4 w-4 animate-spin" />
                    Processando...
                  </>
                ) : (
                  'Confirmar'
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

/* ─── Helpers ──────────────────────────────────────────────── */

import {
  X as XIcon,
  Loader2 as LoaderIcon,
  Search,
  AlertTriangle,
  CheckCircle2,
  DollarSign,
  type LucideIcon,
} from 'lucide-react';

interface TransicaoField {
  name: string;
  label: string;
  type: string;
  placeholder: string;
  required: boolean;
}

interface TransicaoConfig {
  title: string;
  description: string;
  Icon: LucideIcon;
  iconBg: string;
  iconColor: string;
  fields: TransicaoField[];
}

const CAMPOS_DE_VALOR: TransicaoField[] = [
  { name: 'valorProjeto', label: 'Valor do Projeto (R$)', type: 'number', placeholder: '0,00', required: true },
  { name: 'comissao', label: 'Comissão (R$)', type: 'number', placeholder: '0,00', required: true },
];

function getTransicaoConfig({ destino, pedeValores }: ActiveModal): TransicaoConfig {
  const title = `Mover para "${destino.nome}"`;
  switch (destino.tipo) {
    case 'ANALISE':
      return {
        title,
        description: 'Informe a data de envio para análise',
        Icon: Search,
        iconBg: 'bg-blue-100',
        iconColor: 'text-blue-600',
        fields: [
          {
            name: 'dataEnvioAnalise',
            label: 'Data de Envio para Análise',
            type: 'date',
            placeholder: '',
            required: true,
          },
        ],
      };
    case 'PENDENCIA':
      return {
        title,
        description: 'Preencha os dados da pendência encontrada',
        Icon: AlertTriangle,
        iconBg: 'bg-amber-100',
        iconColor: 'text-amber-600',
        fields: [
          {
            name: 'dataResposta',
            label: 'Data da Resposta',
            type: 'date',
            placeholder: '',
            required: true,
          },
          {
            name: 'dataOcorrencia',
            label: 'Data da Ocorrência',
            type: 'date',
            placeholder: '',
            required: true,
          },
          {
            name: 'observacao',
            label: 'Observação',
            type: 'textarea',
            placeholder: 'Descreva a pendência encontrada...',
            required: true,
          },
        ],
      };
    case 'LIBERACAO':
      return {
        title,
        description: 'Informe os valores do projeto liberado',
        Icon: CheckCircle2,
        iconBg: 'bg-green-100',
        iconColor: 'text-green-600',
        fields: CAMPOS_DE_VALOR,
      };
    case 'PAGAMENTO':
      return {
        title,
        description: 'Confirme os dados do pagamento',
        Icon: DollarSign,
        iconBg: 'bg-emerald-100',
        iconColor: 'text-emerald-600',
        fields: [
          ...(pedeValores ? CAMPOS_DE_VALOR : []),
          {
            name: 'dataPagamento',
            label: 'Data do Pagamento',
            type: 'date',
            placeholder: '',
            required: true,
          },
          {
            name: 'confirmacao',
            label: 'Confirmação',
            type: 'checkbox',
            placeholder: 'Confirmo que o pagamento foi realizado',
            required: true,
          },
        ],
      };
    case 'ENCERRAMENTO':
      return {
        title,
        description: 'O projeto sai do andamento. Só o administrador pode desfazer.',
        Icon: XIcon,
        iconBg: 'bg-red-100',
        iconColor: 'text-red-600',
        fields: [
          { name: 'motivoEncerramento', label: 'Motivo', type: 'select', placeholder: 'Escolha o motivo', required: true },
          {
            name: 'detalheEncerramento',
            label: 'Detalhes',
            type: 'textarea',
            placeholder: 'Obrigatório quando for outro motivo',
            required: false,
          },
        ],
      };
    default:
      return {
        title,
        description: 'Confirme a transição do projeto',
        Icon: CheckCircle2,
        iconBg: 'bg-gray-100',
        iconColor: 'text-gray-600',
        fields: [],
      };
  }
}

export default KanbanBoard;
