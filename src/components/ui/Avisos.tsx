"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Trash2 } from "lucide-react";
import { BOTAO_PERIGO, BOTAO_PRINCIPAL, BOTAO_SECUNDARIO, Janela } from "@/components/ui/Janela";
import { SEM_RESPOSTA, SEM_SESSAO } from "@/lib/regra";

interface Aviso {
  /** O que aconteceu. */
  titulo: string;
  /** O que fazer agora. */
  texto?: string;
  /** Botão que leva direto à solução. */
  acao?: { rotulo: string; aoClicar: () => void };
}
interface Pergunta {
  titulo: string;
  texto: string;
  confirmar: string;
}
type Pedido = Aviso | (Pergunta & { responder: (sim: boolean) => void });

let abrir: ((pedido: Pedido) => void) | null = null;

/** Mostra um erro no meio da tela, com o que fazer. Aviso de canto fica só para o que deu certo. */
export function avisar(aviso: Aviso) {
  abrir?.(aviso);
}

/** Erro vindo do servidor. Sessão encerrada vira sempre o mesmo aviso, com o botão de entrar. */
export function avisarErro(titulo: string, texto = SEM_RESPOSTA, acao?: Aviso["acao"]) {
  if (texto === SEM_SESSAO) {
    avisar({ titulo: "Sua sessão terminou", texto: "Por segurança, entre de novo para continuar.", acao: entrarDeNovo });
  } else {
    avisar({ titulo, texto, acao });
  }
}

export function confirmar(pergunta: Pergunta): Promise<boolean> {
  return new Promise((responder) => (abrir ? abrir({ ...pergunta, responder }) : responder(false)));
}

const entrarDeNovo = { rotulo: "Entrar de novo", aoClicar: () => window.location.assign("/login") };

type Resultado = { success: boolean; error?: string };

/** Chama o servidor sem deixar a tela parada quando a conexão cai. */
export function tentar<T extends Resultado>(acao: Promise<T>): Promise<T | (Resultado & { data?: undefined })> {
  return acao.catch(() => ({ success: false, error: SEM_RESPOSTA }));
}

export function Avisos() {
  const [pedido, setPedido] = useState<Pedido | null>(null);

  useEffect(() => {
    abrir = setPedido;
    return () => {
      abrir = null;
    };
  }, []);

  if (!pedido) return null;

  const pergunta = "responder" in pedido;
  const fechar = (sim = false) => {
    setPedido(null);
    if (pergunta) pedido.responder(sim);
    else if (sim) pedido.acao?.aoClicar();
  };

  return (
    <Janela
      titulo={pedido.titulo}
      descricao={<p className="text-[15px] leading-relaxed">{pedido.texto}</p>}
      largura="max-w-md"
      onFechar={() => fechar()}
      icone={
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${pergunta ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`}>
          {pergunta ? <Trash2 className="h-5 w-5" /> : <AlertCircle className="h-5 w-5" />}
        </span>
      }
    >
      <div className="flex flex-wrap justify-end gap-3">
        {pergunta ? (
          <>
            <button type="button" autoFocus onClick={() => fechar()} className={BOTAO_SECUNDARIO}>Cancelar</button>
            <button type="button" onClick={() => fechar(true)} className={BOTAO_PERIGO}>{pedido.confirmar}</button>
          </>
        ) : pedido.acao ? (
          <>
            <button type="button" onClick={() => fechar()} className={BOTAO_SECUNDARIO}>Agora não</button>
            <button type="button" autoFocus onClick={() => fechar(true)} className={BOTAO_PRINCIPAL}>{pedido.acao.rotulo}</button>
          </>
        ) : (
          <button type="button" autoFocus onClick={() => fechar()} className={BOTAO_PRINCIPAL}>Entendi</button>
        )}
      </div>
    </Janela>
  );
}

/** Erro dentro de um formulário: fica junto do botão, e o que foi digitado continua lá. */
export function ErroNoFormulario({ children }: { children?: string | null }) {
  if (!children) return null;
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <p>
        {children}
        {children === SEM_SESSAO && (
          <button type="button" onClick={entrarDeNovo.aoClicar} className="ml-1.5 font-semibold underline">Entrar</button>
        )}
      </p>
    </div>
  );
}
