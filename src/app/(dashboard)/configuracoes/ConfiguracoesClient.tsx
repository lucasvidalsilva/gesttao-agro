"use client";

import { useState } from "react";
import { toast } from "sonner";
import type { Etapa } from "@prisma/client";
import { avisarErro, confirmar, ErroNoFormulario, tentar } from "@/components/ui/Avisos";
import { EtapasEditor } from "./EtapasEditor";
import { Pencil, Plus, Trash2, ShieldCheck, ShieldAlert, Loader2, FileText, Check, X } from "lucide-react";
import {
  salvarTipoDocumento,
  alternarStatusTipoDocumento,
  excluirTipoDocumento,
} from "@/features/configuracoes/actions";

interface TipoDocumento {
  id: string;
  nome: string;
  descricao: string | null;
  obrigatorio: boolean;
  ativo: boolean;
}

export function ConfiguracoesClient({
  initialTiposDocumentos,
  etapas,
}: {
  initialTiposDocumentos: TipoDocumento[];
  etapas: Etapa[];
}) {
  const tipos = initialTiposDocumentos;
  const [loading, setLoading] = useState(false);
  const [editando, setEditando] = useState<TipoDocumento | null>(null);
  const [erro, setErro] = useState<string>();
  /** Muda para limpar o formulário depois de salvar. */
  const [versao, setVersao] = useState(0);
  const [mudando, setMudando] = useState<string | null>(null);

  function editar(tipo: TipoDocumento | null) {
    setEditando(tipo);
    setErro(undefined);
  }

  async function handleSalvar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setErro(undefined);
    setLoading(true);
    const r = await tentar(salvarTipoDocumento(formData, editando?.id));
    setLoading(false);
    if (!r.success) {
      setErro(r.error);
      return;
    }
    toast.success(editando ? "Documento alterado" : "Documento adicionado");
    setEditando(null);
    setVersao((v) => v + 1);
  }

  async function handleAlternarStatus(tipo: TipoDocumento, ativo: boolean) {
    setMudando(tipo.id);
    const r = await tentar(alternarStatusTipoDocumento(tipo.id, ativo));
    setMudando(null);
    if (r.success) toast.success(`"${tipo.nome}" ${ativo ? "voltou para a" : "saiu da"} lista de projetos novos`);
    else avisarErro("O documento não mudou", r.error);
  }

  async function handleExcluir(tipo: TipoDocumento) {
    const sim = await confirmar({
      titulo: `Excluir "${tipo.nome}"?`,
      texto: "Ele sai da lista e não aparece mais em projetos novos. Não dá para desfazer.",
      confirmar: "Excluir documento",
    });
    if (!sim) return;

    setMudando(tipo.id);
    const r = await tentar(excluirTipoDocumento(tipo.id));
    setMudando(null);
    if (r.success) {
      if (editando?.id === tipo.id) editar(null);
      toast.success(`"${tipo.nome}" excluído`);
    } else {
      avisarErro(
        `"${tipo.nome}" não foi excluído`,
        r.error,
        tipo.ativo ? { rotulo: "Desativar", aoClicar: () => void handleAlternarStatus(tipo, false) } : undefined
      );
    }
  }

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-[28px] leading-tight font-semibold tracking-tight text-text-primary">Configurações Gerais</h1>
        <p className="text-sm text-text-tertiary">
          Gerencie os parâmetros globais do sistema.
        </p>
      </div>

      <EtapasEditor etapas={etapas} />

      <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
        {/* Formulário de Criação */}
        <div className="md:col-span-1">
          <div className="rounded-2xl bg-surface p-6 shadow-sm">
            <div className="mb-4 flex items-center gap-3 border-b border-border pb-4">
              <FileText className="h-5 w-5 text-brand-600" />
              <h2 className="text-lg font-bold text-text-primary">{editando ? "Editar documento" : "Novo documento"}</h2>
            </div>

            <form key={editando?.id ?? `novo-${versao}`} onSubmit={handleSalvar} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-text-secondary uppercase">Nome do Documento *</label>
                <input
                  name="nome"
                  required
                  defaultValue={editando?.nome}
                  placeholder="Ex: RG/CPF"
                  className="w-full rounded-xl border border-border bg-surface px-4 py-2 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-text-secondary uppercase">Descrição (Opcional)</label>
                <input
                  name="descricao"
                  defaultValue={editando?.descricao ?? ""}
                  placeholder="Ex: Frente e verso"
                  className="w-full rounded-xl border border-border bg-surface px-4 py-2 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  name="obrigatorio"
                  id="obrigatorio"
                  defaultChecked={editando?.obrigatorio ?? true}
                  className="h-4 w-4 rounded border-gray-300 text-brand-600 focus:ring-brand-600"
                />
                <label htmlFor="obrigatorio" className="text-sm text-text-primary font-medium">
                  Documento Obrigatório
                </label>
              </div>
              <p className="text-[11px] text-text-tertiary ml-6 leading-tight">
                Se marcado, o projeto só sai da etapa inicial depois que este documento for enviado. Vale também para os projetos que já estão nela.
              </p>

              <ErroNoFormulario>{erro}</ErroNoFormulario>

              <button
                type="submit"
                disabled={loading}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-acao px-4 py-2.5 text-sm font-semibold text-acao-texto hover:bg-acao-forte transition-colors disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : editando ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                {editando ? "Salvar" : "Adicionar documento"}
              </button>
              {editando && (
                <button
                  type="button"
                  onClick={() => editar(null)}
                  className="w-full rounded-full border border-border px-4 py-2.5 text-sm font-medium text-text-secondary hover:bg-surface-secondary"
                >
                  Cancelar
                </button>
              )}
            </form>
          </div>
        </div>

        {/* Lista de Documentos */}
        <div className="md:col-span-2">
          <div className="rounded-2xl bg-surface shadow-sm overflow-hidden">
            <div className="flex items-center justify-between border-b border-border p-6 bg-surface-secondary/50">
              <div>
                <h2 className="text-lg font-bold text-text-primary">Checklist de documentos</h2>
                <p className="text-xs text-text-tertiary">Todo projeto novo nasce com esta lista.</p>
              </div>
            </div>

            <div className="divide-y divide-border">
              {tipos.length === 0 ? (
                <div className="p-8 text-center text-text-tertiary text-sm">
                  Nenhum documento na lista. Projetos novos nascem sem checklist.
                </div>
              ) : (
                tipos.map((tipo) => (
                  <div key={tipo.id} className={`flex items-center justify-between p-4 hover:bg-surface-secondary transition-colors ${!tipo.ativo ? 'opacity-60 grayscale' : ''}`}>
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-text-primary text-sm">{tipo.nome}</span>
                        {tipo.obrigatorio ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700 border border-red-200">
                            <ShieldAlert className="h-3 w-3" /> Obrigatório
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-gray-50 px-2 py-0.5 text-[11px] font-medium text-gray-700 border border-gray-200">
                            Opcional
                          </span>
                        )}
                        {!tipo.ativo && (
                          <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-500">
                            Inativo
                          </span>
                        )}
                      </div>
                      {tipo.descricao && (
                        <span className="text-xs text-text-tertiary">{tipo.descricao}</span>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2 pl-3">
                      <button
                        onClick={() => editar(tipo)}
                        disabled={!!mudando}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-text-secondary transition-colors hover:bg-surface-tertiary"
                        title="Editar"
                        aria-label={`Editar ${tipo.nome}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleAlternarStatus(tipo, !tipo.ativo)}
                        disabled={!!mudando}
                        aria-label={`${tipo.ativo ? "Desativar" : "Ativar"} ${tipo.nome}`}
                        className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                          tipo.ativo
                            ? "border-amber-200 bg-amber-50 text-amber-600 hover:bg-amber-100"
                            : "border-green-200 bg-green-50 text-green-600 hover:bg-green-100"
                        }`}
                        title={tipo.ativo ? "Desativar" : "Ativar"}
                      >
                        {mudando === tipo.id ? <Loader2 className="h-4 w-4 animate-spin" /> : tipo.ativo ? <X className="h-4 w-4" /> : <Check className="h-4 w-4" />}
                      </button>
                      <button
                        onClick={() => handleExcluir(tipo)}
                        disabled={!!mudando}
                        aria-label={`Excluir ${tipo.nome}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 transition-colors hover:bg-red-100"
                        title="Excluir"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
