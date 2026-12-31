'use client';

import { useState } from 'react';
import { ArrowRight, CheckCircle2, FileUp, Loader2, Upload } from 'lucide-react';
import { BOTAO_PRINCIPAL, BOTAO_SECUNDARIO, Janela } from '@/components/ui/Janela';
import { ACEITOS, enviarArquivo } from '@/lib/envio';
import type { DocumentoFaltando } from '@/types';

interface EnviarDocumentosModalProps {
  projeto: { nome: string; clienteId: string };
  documentos: DocumentoFaltando[];
  /** Etapa para onde o projeto ia. Vazio logo depois de criar. */
  destino?: string;
  onEnviado: () => void;
  onFechar: () => void;
  onContinuar: () => void;
}

type Situacao = 'enviando' | 'enviado' | { erro: string };

const quantos = (n: number) => (n === 1 ? '1 documento' : `${n} documentos`);

/** Tudo o que falta em um lugar só. Com tudo enviado, segue para a etapa que a pessoa queria. */
export function EnviarDocumentosModal({ projeto, documentos, destino, onEnviado, onFechar, onContinuar }: EnviarDocumentosModalProps) {
  const [situacoes, setSituacoes] = useState<Record<string, Situacao>>({});
  const enviados = documentos.filter((d) => situacoes[d.id] === 'enviado').length;
  const faltam = documentos.length - enviados;
  const enviando = Object.values(situacoes).includes('enviando');

  async function enviar(input: HTMLInputElement, tipoDocumentoId: string) {
    const file = input.files?.[0];
    // Limpar deixa escolher o mesmo arquivo de novo depois de um erro.
    input.value = '';
    if (!file) return;
    const marcar = (s: Situacao) => setSituacoes((antes) => ({ ...antes, [tipoDocumentoId]: s }));
    marcar('enviando');
    const erro = await enviarArquivo(file, { clienteId: projeto.clienteId, tipoDocumentoId });
    marcar(erro ? { erro } : 'enviado');
    if (!erro) onEnviado();
  }

  const titulo =
    faltam === 0
      ? 'Documentos completos'
      : destino
        ? `Envie ${quantos(faltam)} para seguir`
        : `Projeto criado. ${faltam === 1 ? 'Falta' : 'Faltam'} ${quantos(faltam)}`;

  return (
    <Janela
      titulo={titulo}
      descricao={
        destino ? (
          <>O projeto <strong>{projeto.nome}</strong> só vai para {`"${destino}"`} com os documentos obrigatórios.</>
        ) : (
          <>Você pode enviar agora ou depois. Eles são pedidos quando <strong>{projeto.nome}</strong> mudar de etapa.</>
        )
      }
      onFechar={onFechar}
      ocupada={enviando}
      icone={
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${faltam === 0 ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
          {faltam === 0 ? <CheckCircle2 className="h-5 w-5" /> : <FileUp className="h-5 w-5" />}
        </span>
      }
    >
      <div className="mb-4 flex items-center gap-3 text-sm text-text-secondary" aria-live="polite">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-tertiary">
          <div className="h-full rounded-full bg-brand-500 transition-[width] duration-300" style={{ width: `${(enviados / documentos.length) * 100}%` }} />
        </div>
        {enviados} de {documentos.length}
      </div>

      <ul className="space-y-2">
        {documentos.map((doc) => {
          const s = situacoes[doc.id];
          const erro = typeof s === 'object' ? s.erro : null;
          return (
            <li key={doc.id} className={`rounded-xl border p-3 pl-4 ${erro ? 'border-red-200 bg-red-50' : 'border-border'}`}>
              <div className="flex min-h-11 items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-text-primary">{doc.nome}</p>
                  {doc.descricao && <p className="text-sm text-text-secondary">{doc.descricao}</p>}
                </div>
                {s === 'enviado' ? (
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-green-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Enviado
                  </span>
                ) : (
                  <label
                    className={`${BOTAO_PRINCIPAL} shrink-0 cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-500 has-[:disabled]:cursor-default has-[:disabled]:opacity-60`}
                  >
                    {s === 'enviando' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                    {s === 'enviando' ? 'Enviando...' : erro ? 'Tentar de novo' : 'Enviar'}
                    <input
                      type="file"
                      accept={ACEITOS}
                      aria-label={`Enviar ${doc.nome}`}
                      disabled={s === 'enviando'}
                      onChange={(e) => void enviar(e.currentTarget, doc.id)}
                      className="sr-only"
                    />
                  </label>
                )}
              </div>
              {erro && <p role="alert" className="mt-1 text-sm text-red-700">{erro}</p>}
            </li>
          );
        })}
      </ul>

      <p className="mt-4 text-sm text-text-secondary">Ficam no cadastro do cliente e valem para os outros projetos dele.</p>

      <div className="mt-5 flex flex-wrap justify-end gap-3">
        {faltam > 0 ? (
          <button type="button" onClick={onFechar} disabled={enviando} className={BOTAO_SECUNDARIO}>Enviar depois</button>
        ) : (
          <button type="button" autoFocus onClick={onContinuar} className={BOTAO_PRINCIPAL}>
            {destino ? `Continuar para ${destino}` : 'Concluir'}
            {destino && <ArrowRight className="h-4 w-4" />}
          </button>
        )}
      </div>
    </Janela>
  );
}
