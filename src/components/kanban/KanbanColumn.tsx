'use client';

import { Droppable } from '@hello-pangea/dnd';
import { KanbanCard } from '@/components/kanban/KanbanCard';
import { corDaEtapa } from '@/lib/etapas';
import type { KanbanColumn as KanbanColumnType } from '@/types';

interface KanbanColumnProps {
  column: KanbanColumnType;
  onCardClick: (projetoId: string) => void;
  podeMover: boolean;
  /** No celular aparece uma etapa por vez. */
  visivelNoCelular: boolean;
}

export function KanbanColumn({ column, onCardClick, podeMover, visivelNoCelular }: KanbanColumnProps) {
  const cor = corDaEtapa(column.cor);

  return (
    <div className={`${visivelNoCelular ? 'flex' : 'hidden'} w-full flex-shrink-0 flex-col md:flex md:w-[300px]`}>
      {/* Column Header */}
      <div
        className={`mb-3 hidden items-center justify-between md:flex rounded-xl border px-4 py-3 ${cor.fundo} ${cor.borda}`}
      >
        <div className="flex items-center gap-2.5">
          <div className={`h-2.5 w-2.5 rounded-full ${cor.ponto}`} />
          <h3 className={`text-sm font-semibold ${cor.texto}`}>
            {column.nome}
          </h3>
        </div>
        <span
          className={`flex h-6 min-w-[24px] items-center justify-center rounded-full px-2 text-xs font-bold ${cor.contador}`}
        >
          {column.projetos.length}
        </span>
      </div>

      {/* Droppable Zone */}
      <Droppable droppableId={column.id}>
        {(provided, snapshot) => (
          <div
            ref={provided.innerRef}
            {...provided.droppableProps}
            className={`flex min-h-[200px] md:min-h-[500px] flex-1 flex-col gap-2.5 rounded-xl border border-dashed p-2 transition-colors duration-200 ${
              snapshot.isDraggingOver
                ? 'border-brand-300 bg-brand-50/50'
                : 'border-transparent bg-coluna'
            }`}
          >
            {column.projetos.length === 0 && !snapshot.isDraggingOver && (
              <div className="flex flex-1 items-center justify-center">
                <p className="text-sm text-text-tertiary select-none">
                  Nenhum projeto
                </p>
              </div>
            )}

            {column.projetos.map((projeto, index) => (
              <KanbanCard
                key={projeto.id}
                projeto={projeto}
                index={index}
                podeMover={podeMover}
                onClick={() => onCardClick(projeto.id)}
              />
            ))}

            {provided.placeholder}
          </div>
        )}
      </Droppable>
    </div>
  );
}

export default KanbanColumn;
