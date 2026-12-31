'use client';

import { combina } from '@/lib/texto';
import { useState, useRef, useEffect } from 'react';
import { format } from 'date-fns';
import { X, Loader2, Plus, Calendar, UserPlus } from 'lucide-react';
import ClienteFormModal from '@/components/forms/ClienteFormModal';
import { ErroNoFormulario, tentar } from '@/components/ui/Avisos';
import { BOTAO_PRINCIPAL, BOTAO_SECUNDARIO, Janela } from '@/components/ui/Janela';
import type { DocumentoFaltando } from '@/types';
import { criarProjeto } from '@/features/projetos/actions';
import { formatTelefone } from '@/utils/format';
import { toast } from 'sonner';

interface ClienteOption {
  id: string;
  nome: string;
  telefone: string | null;
}

interface CriarProjetoModalProps {
  onClose: () => void;
  onSuccess: (
    projeto: { id: string; nome: string; clienteId: string; etapaId: string; valorProjeto: null },
    faltam: DocumentoFaltando[]
  ) => void;
  clientes: ClienteOption[];
}

export function CriarProjetoModal({
  onClose,
  onSuccess,
  clientes,
}: CriarProjetoModalProps) {
  const [nome, setNome] = useState('');
  const [clienteBusca, setClienteBusca] = useState('');
  const [cliente, setCliente] = useState<ClienteOption | null>(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const [cadastrando, setCadastrando] = useState(false);
  const [dataInicio, setDataInicio] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string>();
  const [falta, setFalta] = useState<{ nome?: string; cliente?: string; dataInicio?: string }>({});

  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputClienteRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setShowDropdown(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const clientesFiltrados = clientes.filter((c) => combina(clienteBusca, [c.nome], [c.telefone]));

  function selecionar(escolhido: ClienteOption) {
    setCliente(escolhido);
    setClienteBusca(escolhido.nome);
    setShowDropdown(false);
    setFalta((f) => ({ ...f, cliente: undefined }));
  }

  function handleClienteInputChange(value: string) {
    setClienteBusca(value);
    setShowDropdown(true);
    if (value !== cliente?.nome) setCliente(null);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro(undefined);

    const vazios = {
      nome: nome.trim().length < 3 ? 'Dê um nome com pelo menos 3 letras.' : undefined,
      cliente: cliente ? undefined : clienteBusca ? 'Clique no cliente na lista para escolher.' : 'Escolha o cliente deste projeto.',
      dataInicio: dataInicio ? undefined : 'Informe a data de início.',
    };
    setFalta(vazios);
    const primeiro = vazios.nome ? 'projeto-nome' : vazios.cliente ? 'projeto-cliente' : vazios.dataInicio && 'projeto-data-inicio';
    if (primeiro || !cliente) {
      document.getElementById(primeiro || 'projeto-cliente')?.focus();
      return;
    }

    setLoading(true);
    const formData = new FormData();
    formData.set('nome', nome.trim());
    formData.set('clienteId', cliente.id);
    formData.set('dataInicio', dataInicio);

    const r = await tentar(criarProjeto(formData));
    if (r.success && r.data?.projetoId) {
      toast.success('Projeto criado');
      onSuccess({ id: r.data.projetoId, nome: nome.trim(), clienteId: cliente.id, etapaId: '', valorProjeto: null }, r.data.faltam ?? []);
      return;
    }
    setErro(r.error);
    setLoading(false);
  }

  return (
    <>
      <Janela
        titulo="Novo projeto"
        descricao="O projeto começa na primeira etapa do quadro."
        onFechar={onClose}
        ocupada={loading}
        icone={
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-100">
            <Plus className="h-5 w-5 text-brand-600" />
          </span>
        }
      >
          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            {/* Nome do Projeto */}
            <div className="space-y-1.5">
              <label
                htmlFor="projeto-nome"
                className="block text-sm font-medium text-text-primary"
              >
                Nome do Projeto <span className="text-red-500">*</span>
              </label>
              <input
                id="projeto-nome"
                type="text"
                autoFocus
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex: Financiamento Rural - Fazenda São João"
                aria-invalid={!!falta.nome}
                className="h-11 w-full rounded-lg border border-gray-200 bg-surface px-3 text-sm text-text-primary placeholder:text-text-tertiary focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100 aria-invalid:border-red-500"
                disabled={loading}
              />
              <Falta>{falta.nome}</Falta>
            </div>

            {/* Cliente */}
            <div className="relative space-y-1.5" ref={dropdownRef}>
              <label
                htmlFor="projeto-cliente"
                className="block text-sm font-medium text-text-primary"
              >
                Cliente <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="projeto-cliente"
                  ref={inputClienteRef}
                  type="text"
                  value={clienteBusca}
                  onChange={(e) => handleClienteInputChange(e.target.value)}
                  onFocus={() => setShowDropdown(true)}
                  aria-invalid={!!falta.cliente}
                  placeholder="Nome ou telefone"
                  className={`h-10 w-full rounded-lg border px-3 text-sm text-text-primary placeholder:text-text-tertiary transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-brand-100 aria-invalid:border-red-500 ${
                    cliente
                      ? 'border-brand-300 bg-brand-50'
                      : 'border-gray-200 bg-surface focus:border-brand-400'
                  }`}
                  disabled={loading}
                  autoComplete="off"
                />
                {cliente && (
                  <button
                    type="button"
                    onClick={() => {
                      setCliente(null);
                      setClienteBusca('');
                      inputClienteRef.current?.focus();
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded-full bg-gray-200 text-gray-500 transition-colors hover:bg-gray-300 hover:text-gray-700"
                    aria-label="Limpar seleção"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>

              {/* Dropdown */}
              {showDropdown && !cliente && (
                <div className="absolute z-20 mt-1 max-h-52 w-full overflow-y-auto rounded-lg border border-gray-200 bg-surface shadow-lg">
                  {clientesFiltrados.length === 0 && (
                    <div className="px-4 py-3 text-sm text-text-secondary">
                      {clientes.length === 0 ? 'Nenhum cliente cadastrado ainda.' : 'Nenhum cliente com esse nome ou telefone.'}
                    </div>
                  )}
                  {clientesFiltrados.map((cliente) => (
                      <button
                        key={cliente.id}
                        type="button"
                        onClick={() => selecionar(cliente)}
                        className="flex w-full items-center justify-between px-4 py-2.5 text-left transition-colors hover:bg-brand-50"
                      >
                        <div>
                          <p className="text-sm font-medium text-text-primary">
                            {cliente.nome}
                          </p>
                          <p className="text-xs text-text-tertiary">
                            {cliente.telefone ? formatTelefone(cliente.telefone) : 'Sem telefone'}
                          </p>
                        </div>
                      </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setShowDropdown(false);
                      setCadastrando(true);
                    }}
                    className="sticky bottom-0 flex w-full items-center gap-2 border-t border-border bg-surface px-4 py-3 text-left text-sm font-semibold text-brand-700 hover:bg-brand-50"
                  >
                    <UserPlus className="h-4 w-4" />
                    Cadastrar cliente novo
                  </button>
                </div>
              )}
              <Falta>{falta.cliente}</Falta>
            </div>

            {/* Data de Início */}
            <div className="space-y-1.5">
              <label
                htmlFor="projeto-data-inicio"
                className="block text-sm font-medium text-text-primary"
              >
                Data de Início <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Calendar className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-tertiary pointer-events-none" />
                <input
                  id="projeto-data-inicio"
                  type="date"
                  value={dataInicio}
                  onChange={(e) => setDataInicio(e.target.value)}
                  aria-invalid={!!falta.dataInicio}
                  className="h-10 w-full rounded-lg border border-gray-200 bg-surface pl-10 pr-3 text-sm text-text-primary transition-all duration-200 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                  disabled={loading}
                />
              </div>
              <Falta>{falta.dataInicio}</Falta>
            </div>

            <ErroNoFormulario>{erro}</ErroNoFormulario>

            <div className="flex flex-wrap justify-end gap-3">
              <button type="button" onClick={onClose} disabled={loading} className={BOTAO_SECUNDARIO}>Cancelar</button>
              <button type="submit" disabled={loading} className={BOTAO_PRINCIPAL}>
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {loading ? 'Criando...' : 'Criar projeto'}
              </button>
            </div>
          </form>
      </Janela>

      <ClienteFormModal isOpen={cadastrando} onClose={() => setCadastrando(false)} onCriado={selecionar} />
    </>
  );
}

function Falta({ children }: { children?: string }) {
  return children ? <p role="alert" className="text-sm text-red-700">{children}</p> : null;
}
