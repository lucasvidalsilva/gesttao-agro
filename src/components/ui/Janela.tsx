"use client";

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

interface JanelaProps {
  titulo: string;
  descricao?: React.ReactNode;
  icone?: React.ReactNode;
  onFechar: () => void;
  /** Enquanto salva, Esc e clique fora não fecham. */
  ocupada?: boolean;
  largura?: string;
  children: React.ReactNode;
}

/** Janela sobre a tela. O <dialog> do navegador prende o foco e fica acima de tudo. */
export function Janela({ titulo, descricao, icone, onFechar, ocupada = false, largura = "max-w-lg", children }: JanelaProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const janela = ref.current;
    const antes = document.body.style.overflow;
    janela?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = antes;
      janela?.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      // O seletor de arquivos também dispara "cancel", que sobe até aqui. Só vale o da própria janela.
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        if (!ocupada) onFechar();
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !ocupada) onFechar();
      }}
      className={`janela m-auto w-[calc(100%-2rem)] ${largura} rounded-2xl bg-surface p-0 text-text-primary shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-sm animate-scale-in`}
    >
      <div className="flex items-start gap-3 px-6 pb-4 pt-6">
        {icone}
        <div className="min-w-0 flex-1">
          <h2 id={id} className="text-xl font-semibold leading-snug tracking-tight">{titulo}</h2>
          {descricao && <div className="mt-1 text-sm text-text-secondary">{descricao}</div>}
        </div>
        <button
          type="button"
          onClick={onFechar}
          disabled={ocupada}
          aria-label="Fechar"
          className="-mr-2 -mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-lg text-text-tertiary hover:bg-surface-tertiary hover:text-text-primary disabled:opacity-40"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="px-6 pb-6">{children}</div>
    </dialog>
  );
}

export const BOTAO_PRINCIPAL =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-acao px-5 text-sm font-semibold text-acao-texto hover:bg-acao-forte disabled:opacity-50";
export const BOTAO_SECUNDARIO =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-border px-5 text-sm font-medium text-text-secondary hover:bg-surface-tertiary disabled:opacity-50";
export const BOTAO_PERIGO =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-perigo px-5 text-sm font-semibold text-white hover:bg-perigo-forte disabled:opacity-50";
