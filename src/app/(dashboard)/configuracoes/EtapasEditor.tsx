"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { Etapa } from "@prisma/client";
import { avisarErro, confirmar, ErroNoFormulario, tentar } from "@/components/ui/Avisos";
import { excluirEtapa, reordenarEtapas, salvarEtapa } from "@/features/etapas/actions";
import { corDaEtapa, CORES, TIPOS_EDITAVEIS, TIPOS_ETAPA, TIPOS_FIXOS, type TipoEtapa } from "@/lib/etapas";

const campo =
  "h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100";
const icone =
  "flex h-8 w-8 items-center justify-center rounded-lg text-text-tertiary transition-colors hover:bg-surface-tertiary hover:text-text-primary disabled:opacity-30";

export function EtapasEditor({ etapas }: { etapas: Etapa[] }) {
  const router = useRouter();
  const [editando, setEditando] = useState<string | null>(null);
  const [erro, setErro] = useState<string>();
  const [ocupado, iniciar] = useTransition();

  const meio = etapas.filter((e) => !TIPOS_FIXOS.includes(e.tipo));

  function executar(acao: () => Promise<{ success: boolean; error?: string }>, aviso: string, noFormulario = false) {
    setErro(undefined);
    iniciar(async () => {
      const r = await tentar(acao());
      if (!r.success) {
        if (noFormulario) setErro(r.error);
        else avisarErro("As etapas não mudaram", r.error);
        return;
      }
      toast.success(aviso);
      setEditando(null);
      router.refresh();
    });
  }

  function abrir(id: string | null) {
    setErro(undefined);
    setEditando(id);
  }

  function mover(i: number, passo: number) {
    const ids = meio.map((e) => e.id);
    [ids[i], ids[i + passo]] = [ids[i + passo], ids[i]];
    executar(() => reordenarEtapas(ids), "Ordem alterada");
  }

  function salvar(form: FormData, id?: string) {
    const texto = (nome: string) => String(form.get(nome) ?? "");
    executar(
      () =>
        salvarEtapa({
          id,
          nome: texto("nome"),
          cor: texto("cor"),
          tipo: (texto("tipo") || undefined) as (typeof TIPOS_EDITAVEIS)[number] | undefined,
        }),
      id ? "Etapa alterada" : "Etapa criada",
      true
    );
  }

  return (
    <section className="rounded-2xl bg-surface shadow-sm" aria-busy={ocupado}>
      <div className="flex items-center justify-between gap-4 border-b border-border p-4 sm:p-6">
        <div>
          <h2 className="text-lg font-bold text-text-primary">Etapas do projeto</h2>
          <p className="text-sm text-text-tertiary">As colunas do quadro, na ordem em que aparecem.</p>
        </div>
        <button
          onClick={() => abrir("nova")}
          disabled={ocupado || editando === "nova"}
          className="flex shrink-0 items-center gap-2 rounded-full bg-acao px-4 py-2.5 text-sm font-semibold text-acao-texto hover:bg-acao-forte disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Nova etapa
        </button>
      </div>

      <ul className="divide-y divide-border">
        {etapas.map((etapa) => {
          const i = meio.indexOf(etapa);
          return (
            <li key={etapa.id} className="px-4 py-3 sm:px-6">
              {editando === etapa.id ? (
                <Formulario etapa={etapa} ocupado={ocupado} onSalvar={(f) => salvar(f, etapa.id)} erro={erro} onCancelar={() => abrir(null)} />
              ) : (
                <div className="flex items-center gap-1 sm:gap-3">
                  <span className={`mr-2 h-3 w-3 shrink-0 rounded-full sm:mr-0 ${corDaEtapa(etapa.cor).ponto}`} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-text-primary">{etapa.nome}</p>
                    <p className="text-xs text-text-tertiary">
                      {TIPOS_ETAPA[etapa.tipo as TipoEtapa]}
                      {i < 0 && ". Etapa fixa: só nome e cor mudam"}
                    </p>
                  </div>
                  {i >= 0 && (
                    <>
                      <button className={icone} disabled={ocupado || i === 0} onClick={() => mover(i, -1)} aria-label={`Subir ${etapa.nome}`}>
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button className={icone} disabled={ocupado || i === meio.length - 1} onClick={() => mover(i, 1)} aria-label={`Descer ${etapa.nome}`}>
                        <ArrowDown className="h-4 w-4" />
                      </button>
                    </>
                  )}
                  <button className={icone} disabled={ocupado} onClick={() => abrir(etapa.id)} aria-label={`Editar ${etapa.nome}`}>
                    <Pencil className="h-4 w-4" />
                  </button>
                  {i >= 0 && (
                    <button
                      className={icone}
                      disabled={ocupado}
                      aria-label={`Excluir ${etapa.nome}`}
                      onClick={async () => {
                        const sim = await confirmar({
                          titulo: `Excluir a etapa "${etapa.nome}"?`,
                          texto: "A coluna sai do quadro de todo mundo. Só dá certo se ela estiver sem projetos.",
                          confirmar: "Excluir etapa",
                        });
                        if (sim) executar(() => excluirEtapa(etapa.id), "Etapa excluída");
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
        {editando === "nova" && (
          <li className="px-4 py-4 sm:px-6">
            <Formulario ocupado={ocupado} onSalvar={(f) => salvar(f)} erro={erro} onCancelar={() => abrir(null)} />
          </li>
        )}
      </ul>
    </section>
  );
}

function Formulario({
  etapa,
  ocupado,
  erro,
  onSalvar,
  onCancelar,
}: {
  etapa?: Etapa;
  ocupado: boolean;
  erro?: string;
  onSalvar: (form: FormData) => void;
  onCancelar: () => void;
}) {
  const fixa = !!etapa && TIPOS_FIXOS.includes(etapa.tipo);
  return (
    // onSubmit e não action: em caso de erro, o que foi digitado continua no formulário.
    <form
      className="grid gap-3 sm:grid-cols-[1fr_9rem_1fr_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        onSalvar(new FormData(e.currentTarget));
      }}
    >
      <label className="text-xs font-semibold text-text-secondary">
        Nome
        <input name="nome" required minLength={2} maxLength={40} autoFocus defaultValue={etapa?.nome} className={`${campo} mt-1`} />
      </label>
      <label className="text-xs font-semibold text-text-secondary">
        Cor
        <select name="cor" defaultValue={etapa?.cor ?? "cinza"} className={`${campo} mt-1`}>
          {Object.entries(CORES).map(([id, cor]) => (
            <option key={id} value={id}>{cor.nome}</option>
          ))}
        </select>
      </label>
      {fixa ? (
        <p className="pb-2.5 text-xs text-text-tertiary">{TIPOS_ETAPA[etapa.tipo as TipoEtapa]}</p>
      ) : (
        <label className="text-xs font-semibold text-text-secondary">
          Ao receber um projeto
          <select name="tipo" defaultValue={etapa?.tipo ?? "COMUM"} className={`${campo} mt-1`}>
            {TIPOS_EDITAVEIS.map((tipo) => (
              <option key={tipo} value={tipo}>{TIPOS_ETAPA[tipo]}</option>
            ))}
          </select>
        </label>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={onCancelar} disabled={ocupado} className="h-10 rounded-lg border border-border px-3 text-sm font-medium text-text-secondary hover:bg-surface-secondary">
          Cancelar
        </button>
        <button disabled={ocupado} className="flex h-10 items-center gap-2 rounded-full bg-acao px-4 text-sm font-semibold text-acao-texto hover:bg-acao-forte disabled:opacity-50">
          {ocupado && <Loader2 className="h-4 w-4 animate-spin" />}
          Salvar
        </button>
      </div>
      <div className="empty:hidden sm:col-span-full">
        <ErroNoFormulario>{erro}</ErroNoFormulario>
      </div>
    </form>
  );
}
