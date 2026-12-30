'use client';

import { useState } from 'react';
import { Loader2, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Etapa } from '@prisma/client';
import { desfazerMudanca, type buscarProjetoDetalhe } from '@/features/projetos/actions';
import { impedimento } from '@/lib/etapas';

type Projeto = NonNullable<Awaited<ReturnType<typeof buscarProjetoDetalhe>>>;

const campo =
  'h-10 min-w-0 flex-1 rounded-lg border border-gray-200 bg-surface px-3 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100';

/** Rodapé do projeto aberto: mudar de etapa e, para o admin, desfazer a última mudança. */
export function AcoesDoProjeto({
  projeto,
  etapas,
  podeMover,
  onMover,
  onDesfeito,
}: {
  projeto: Projeto;
  etapas: Etapa[];
  podeMover: boolean;
  onMover: (etapaId: string) => void;
  onDesfeito: () => Promise<void>;
}) {
  const [destino, setDestino] = useState('');
  const [confirmando, setConfirmando] = useState(false);
  const [assume, setAssume] = useState('');
  const [salvando, setSalvando] = useState(false);

  const { desfazer } = projeto;
  const destinos = podeMover ? etapas.filter((e) => !impedimento(projeto.etapa, e)) : [];
  if (!desfazer && destinos.length === 0) return null;

  async function confirmar() {
    setSalvando(true);
    const r = await desfazerMudanca(projeto.id, desfazer!.transicaoId, assume || undefined).catch(() => ({
      success: false,
      error: 'Sem resposta do servidor. Confira o projeto antes de repetir.',
    }));
    if (r.success) toast.success('Mudança desfeita');
    else toast.error(r.error ?? 'Não foi possível desfazer');
    await onDesfeito();
    setSalvando(false);
    setConfirmando(false);
  }

  return (
    <div className="shrink-0 space-y-3 border-t border-gray-100 px-6 py-4">
      {destinos.length > 0 && !confirmando && (
        <div className="flex gap-2">
          <select aria-label="Mover para" className={campo} value={destino} onChange={(e) => setDestino(e.target.value)}>
            <option value="">Mover para...</option>
            {destinos.map((e) => (
              <option key={e.id} value={e.id}>{e.nome}</option>
            ))}
          </select>
          <button
            type="button"
            disabled={!destino}
            onClick={() => onMover(destino)}
            className="h-10 rounded-full bg-acao px-5 text-sm font-medium text-acao-texto hover:bg-acao-forte disabled:opacity-50"
          >
            Mover
          </button>
        </div>
      )}

      {desfazer && !confirmando && (
        <button
          type="button"
          onClick={() => setConfirmando(true)}
          className="flex items-center gap-2 text-sm font-medium text-text-secondary hover:text-text-primary"
        >
          <Undo2 className="h-4 w-4" />
          Desfazer última mudança
        </button>
      )}

      {desfazer && confirmando && (
        <div className="space-y-3">
          <p className="text-sm text-text-primary">
            O projeto volta de <strong>{projeto.etapa.nome}</strong> para <strong>{desfazer.para}</strong>, com os dados
            que tinha antes.
            {desfazer.etapaExcluida && ' A etapa em que ele estava foi excluída.'}
          </p>
          {desfazer.assumir && (
            <label className="block text-sm text-text-primary">
              {projeto.responsavel.name} não está mais ativo. Quem assume?
              <select className={`${campo} mt-1.5 w-full`} value={assume} onChange={(e) => setAssume(e.target.value)}>
                <option value="">Escolha uma pessoa</option>
                {desfazer.assumir.map((u) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
            </label>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={salvando}
              onClick={() => setConfirmando(false)}
              className="h-10 rounded-lg border border-gray-200 px-4 text-sm font-medium text-text-secondary hover:bg-gray-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={salvando || (!!desfazer.assumir && !assume)}
              onClick={confirmar}
              className="flex h-10 items-center gap-2 rounded-full bg-acao px-4 text-sm font-medium text-acao-texto hover:bg-acao-forte disabled:opacity-50"
            >
              {salvando && <Loader2 className="h-4 w-4 animate-spin" />}
              Desfazer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
