'use client';

import { useState } from 'react';
import { format } from 'date-fns';
import { AlertTriangle, CheckCircle2, DollarSign, Loader2, Search, X as XIcon, type LucideIcon } from 'lucide-react';
import type { Etapa } from '@prisma/client';
import { ErroNoFormulario } from '@/components/ui/Avisos';
import { BOTAO_PRINCIPAL, BOTAO_SECUNDARIO, Janela } from '@/components/ui/Janela';
import { MOTIVOS_ENCERRAMENTO } from '@/lib/etapas';

interface Transicao {
  destino: Etapa;
  /** Chegou ao pagamento sem passar pela liberação. */
  pedeValores: boolean;
}

/** O que a etapa de destino pede. onConfirmar devolve o erro para mostrar aqui, ou nada se deu certo. */
export function TransicaoModal({
  transicao,
  onFechar,
  onConfirmar,
}: {
  transicao: Transicao;
  onFechar: () => void;
  onConfirmar: (formData: FormData) => Promise<string | undefined>;
}) {
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string>();
  const config = getTransicaoConfig(transicao);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setErro(undefined);
    setLoading(true);
    setErro(await onConfirmar(formData));
    setLoading(false);
  }

  return (
    <Janela
      titulo={config.title}
      descricao={config.description}
      onFechar={onFechar}
      ocupada={loading}
      icone={
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${config.iconBg}`}>
          <config.Icon className={`h-5 w-5 ${config.iconColor}`} />
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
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
                className="w-full rounded-lg border border-gray-200 bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-tertiary transition-all duration-200 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100 resize-none"
                disabled={loading}
              />
            ) : field.type === 'select' ? (
              <select
                id={`transicao-${field.name}`}
                name={field.name}
                required={field.required}
                defaultValue=""
                className="h-10 w-full rounded-lg border border-gray-200 bg-surface px-3 text-sm text-text-primary focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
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
                className="h-10 w-full rounded-lg border border-gray-200 bg-surface px-3 text-sm text-text-primary placeholder:text-text-tertiary transition-all duration-200 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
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
                defaultValue={field.hoje ? format(new Date(), 'yyyy-MM-dd') : undefined}
                placeholder={field.placeholder}
                required={field.required}
                className="h-10 w-full rounded-lg border border-gray-200 bg-surface px-3 text-sm text-text-primary placeholder:text-text-tertiary transition-all duration-200 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                disabled={loading}
              />
            )}
          </div>
        ))}

        <ErroNoFormulario>{erro}</ErroNoFormulario>

        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onFechar} disabled={loading} className={BOTAO_SECUNDARIO}>Cancelar</button>
          <button type="submit" disabled={loading} className={BOTAO_PRINCIPAL}>
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {loading ? 'Movendo...' : 'Mover projeto'}
          </button>
        </div>
      </form>
    </Janela>
  );
}

interface TransicaoField {
  name: string;
  label: string;
  type: string;
  placeholder: string;
  required: boolean;
  /** Data que quase sempre é a de hoje. */
  hoje?: boolean;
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

function getTransicaoConfig({ destino, pedeValores }: Transicao): TransicaoConfig {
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
            hoje: true,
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
            hoje: true,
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
            hoje: true,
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
