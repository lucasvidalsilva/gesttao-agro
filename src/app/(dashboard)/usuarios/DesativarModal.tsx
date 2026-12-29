"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { buscarCarteira, desativarUsuario } from "@/features/usuarios/actions";
import { getStatusLabel } from "@/lib/kanban-rules";

type Carteira = NonNullable<Awaited<ReturnType<typeof buscarCarteira>>>;

const campo =
  "h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-green-500/20 focus:border-green-500 disabled:opacity-50";

export default function DesativarModal({
  usuario,
  onClose,
}: {
  usuario: { id: string; name: string };
  onClose: () => void;
}) {
  const [carteira, setCarteira] = useState<Carteira | null>(null);
  const [destinos, setDestinos] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  const carregar = useCallback(async () => {
    const nova = await buscarCarteira(usuario.id).catch(() => null);
    if (!nova) {
      setErro("Não foi possível carregar os projetos. Feche e tente de novo.");
      return;
    }
    // Mantém o que já foi escolhido e continua válido.
    const aptos = new Set(nova.destinatarios.map((d) => d.id));
    setDestinos((antes) =>
      Object.fromEntries(
        nova.projetos.filter((p) => aptos.has(antes[p.id])).map((p) => [p.id, antes[p.id]])
      )
    );
    setCarteira(nova);
  }, [usuario.id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- só grava depois da resposta do servidor
    void carregar();
  }, [carregar]);

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !salvando) onClose();
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [onClose, salvando]);

  const projetos = carteira?.projetos ?? [];
  const faltam = projetos.filter((p) => !destinos[p.id]).length;
  const valores = new Set(projetos.map((p) => destinos[p.id] ?? ""));
  const paraTodos = valores.size === 1 ? [...valores][0] : "";
  const semDestinatario = projetos.length > 0 && carteira?.destinatarios.length === 0;

  async function confirmar() {
    setErro("");
    setSalvando(true);
    const r = await desativarUsuario(
      usuario.id,
      projetos.map((p) => ({ projetoId: p.id, responsavelId: destinos[p.id] }))
    ).catch(() => ({
      success: false,
      error: "Sem resposta do servidor. Confira a lista de usuários antes de repetir.",
    }));

    if (r.success) {
      toast.success(`Conta de ${usuario.name} desativada`);
      onClose();
      return;
    }
    await carregar();
    setErro(r.error ?? "Não foi possível desativar");
    setSalvando(false);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/20 backdrop-blur-sm"
        onClick={() => !salvando && onClose()}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="desativar-titulo"
        className="relative flex max-h-full w-full max-w-2xl flex-col rounded-2xl border border-gray-100 bg-white shadow-2xl animate-scale-in"
      >
        <div className="flex items-start justify-between gap-4 border-b border-gray-100 p-6">
          <div>
            <h2 id="desativar-titulo" className="text-lg font-semibold text-gray-900">
              Desativar {usuario.name}
            </h2>
            {carteira && (
              <p className="mt-1 text-sm text-gray-500">
                {projetos.length === 0
                  ? "Nenhum projeto em aberto. A conta perde o acesso na hora."
                  : "Escolha quem assume cada projeto em aberto. A conta perde o acesso ao confirmar."}
              </p>
            )}
          </div>
          <button
            autoFocus
            onClick={onClose}
            disabled={salvando}
            aria-label="Fechar"
            className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-6 empty:hidden">
          {!carteira && !erro && (
            <Loader2 aria-label="Carregando" className="mx-auto h-5 w-5 animate-spin text-gray-400" />
          )}

          {projetos.length > 1 && !semDestinatario && (
            <label className="block rounded-xl bg-gray-50 p-4 text-sm font-medium text-gray-700">
              Passar todos para
              <select
                className={`${campo} mt-1.5`}
                value={paraTodos}
                disabled={salvando}
                onChange={(e) =>
                  setDestinos(Object.fromEntries(projetos.map((p) => [p.id, e.target.value])))
                }
              >
                <option value="">
                  {faltam === projetos.length ? "Escolha uma pessoa" : "Dividido abaixo"}
                </option>
                <Opcoes carteira={carteira!} />
              </select>
            </label>
          )}

          {projetos.length > 0 && !semDestinatario && (
            <ul className="divide-y divide-gray-100">
              {projetos.map((p) => (
                <li key={p.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-gray-900">{p.nome}</p>
                    <p className="truncate text-xs text-gray-500">
                      {p.cliente.nome} · {getStatusLabel(p.status)}
                    </p>
                  </div>
                  <select
                    aria-label={`Novo responsável por ${p.nome}`}
                    className={`${campo} sm:w-72`}
                    value={destinos[p.id] ?? ""}
                    disabled={salvando}
                    onChange={(e) => setDestinos((d) => ({ ...d, [p.id]: e.target.value }))}
                  >
                    <option value="">Escolha</option>
                    <Opcoes carteira={carteira!} />
                  </select>
                </li>
              ))}
            </ul>
          )}

          {semDestinatario && (
            <p className="text-sm text-gray-700">
              Não há outra pessoa ativa para receber os projetos. Crie ou reative um colaborador antes.
            </p>
          )}
          {!!carteira?.pagos && (
            <p className="text-xs text-gray-500">
              {carteira.pagos === 1
                ? "1 projeto pago continua"
                : `${carteira.pagos} projetos pagos continuam`}{" "}
              no nome de {usuario.name}, para consulta do administrador.
            </p>
          )}
        </div>

        <div className="space-y-3 border-t border-gray-100 p-6">
          {erro && (
            <p role="alert" className="rounded-xl bg-red-50 px-4 py-2 text-sm text-red-600">
              {erro}
            </p>
          )}
          <div className="flex items-center justify-end gap-3">
            {faltam > 0 && !semDestinatario && (
              <span className="mr-auto text-sm text-gray-500">
                {faltam === 1 ? "Falta 1 projeto" : `Faltam ${faltam} projetos`}
              </span>
            )}
            <button
              onClick={onClose}
              disabled={salvando}
              className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancelar
            </button>
            <button
              onClick={confirmar}
              disabled={!carteira || faltam > 0 || salvando}
              className="flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
            >
              {salvando && <Loader2 className="h-4 w-4 animate-spin" />}
              {projetos.length > 0 ? "Passar projetos e desativar" : "Desativar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Opcoes({ carteira }: { carteira: Carteira }) {
  return carteira.destinatarios.map((d) => (
    <option key={d.id} value={d.id}>
      {d.name} ({d.emAberto} em aberto)
    </option>
  ));
}
