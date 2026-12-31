"use client";

import { useEffect, useRef, useState } from "react";
import { BOTAO_PRINCIPAL } from "@/components/ui/Janela";
import type { Passo } from "@/components/layout/passosDoGuia";

type Caixa = { x: number; y: number; w: number; h: number };

const FOLGA = 8;
const DISTANCIA = 14;
const MARGEM = 16;

/** Parte visível do elemento apontado, ou null se ele não está na tela. */
function medir(alvo?: string): Caixa | null {
  const el = alvo && document.querySelector(`[data-guia="${alvo}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const x = Math.max(r.left - FOLGA, 4);
  const y = Math.max(r.top - FOLGA, 4);
  const w = Math.min(r.right + FOLGA, window.innerWidth - 4) - x;
  const h = Math.min(r.bottom + FOLGA, window.innerHeight - 4) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : null;
}

/** Ao lado, embaixo ou em cima do alvo, onde couber. Alvo grande demais: na parte de baixo da tela. */
function posicionar(c: Caixa | null, largura: number, altura: number) {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const prender = (v: number, max: number) => Math.max(MARGEM, Math.min(v, max - MARGEM));
  const meio = { left: (W - largura) / 2, top: (H - altura) / 2 };
  if (!c) return meio;
  const top = prender(c.y + c.h / 2 - altura / 2, H - altura);
  const left = prender(c.x + c.w / 2 - largura / 2, W - largura);
  if (c.x + c.w + DISTANCIA + largura + MARGEM <= W) return { left: c.x + c.w + DISTANCIA, top };
  if (c.y + c.h + DISTANCIA + altura + MARGEM <= H) return { left, top: c.y + c.h + DISTANCIA };
  if (c.y - DISTANCIA - altura >= MARGEM) return { left, top: c.y - DISTANCIA - altura };
  return { left: meio.left, top: H - altura - 32 };
}

/** Balões que apontam cada parte da tela. Fica acima de tudo, e o resto não recebe clique. */
export function Guia({ passos, onMenu, onFim }: { passos: Passo[]; onMenu: (aberto: boolean) => void; onFim: () => void }) {
  const [i, setI] = useState(0);
  const [caixa, setCaixa] = useState<Caixa | null>(null);
  const [lugar, setLugar] = useState<{ left: number; top: number } | null>(null);
  const janela = useRef<HTMLDialogElement>(null);
  const balao = useRef<HTMLDivElement>(null);
  const avancar = useRef<HTMLButtonElement>(null);
  const passo = passos[i];
  const ultimo = i === passos.length - 1;

  useEffect(() => {
    const el = janela.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  useEffect(() => {
    onMenu(!!passo.noMenu);
    document.querySelector(`[data-guia="${passo.alvo}"]`)?.scrollIntoView({ block: "nearest", behavior: "instant" });
    avancar.current?.focus();

    // O alvo se mexe enquanto o menu do celular abre e quando a janela muda de tamanho.
    let quadro = 0;
    let antes = "";
    const acompanhar = () => {
      const c = medir(passo.alvo);
      const { offsetWidth = 0, offsetHeight = 0 } = balao.current ?? {};
      const novo = posicionar(c, offsetWidth, offsetHeight);
      const chave = JSON.stringify([c, novo]);
      if (chave !== antes) {
        antes = chave;
        setCaixa(c);
        setLugar(novo);
      }
      quadro = requestAnimationFrame(acompanhar);
    };
    quadro = requestAnimationFrame(acompanhar);
    return () => cancelAnimationFrame(quadro);
  }, [passo, onMenu]);

  return (
    <dialog
      ref={janela}
      aria-labelledby="guia-titulo"
      aria-describedby="guia-texto"
      onCancel={(e) => {
        e.preventDefault();
        onFim();
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-transparent p-0 backdrop:bg-transparent"
    >
      <div
        aria-hidden="true"
        className={`absolute rounded-2xl shadow-[0_0_0_200vmax_rgba(8,20,14,0.66)] ${caixa ? "outline-3 outline-acao" : ""}`}
        style={caixa ? { left: caixa.x, top: caixa.y, width: caixa.w, height: caixa.h } : { left: "50%", top: "50%" }}
      />
      <div
        ref={balao}
        className="absolute w-[min(350px,calc(100vw-32px))] rounded-2xl bg-surface p-5 text-text-primary shadow-2xl transition-[left,top] duration-200"
        style={lugar ?? { visibility: "hidden" }}
      >
        <h2 id="guia-titulo" className="text-balance text-lg font-semibold leading-snug tracking-tight">{passo.titulo}</h2>
        <p id="guia-texto" className="mt-1.5 text-[15px] leading-relaxed text-text-secondary">{passo.texto}</p>
        <div className="mt-5 flex items-center gap-1">
          <span className="mr-auto text-sm text-text-tertiary">{i + 1} de {passos.length}</span>
          {!ultimo && (
            <button type="button" onClick={onFim} className="min-h-11 rounded-full px-3 text-sm font-medium text-text-secondary hover:text-text-primary">Pular</button>
          )}
          {i > 0 && (
            <button type="button" onClick={() => setI(i - 1)} className="min-h-11 rounded-full px-3 text-sm font-medium text-text-secondary hover:text-text-primary">Voltar</button>
          )}
          <button ref={avancar} type="button" onClick={() => (ultimo ? onFim() : setI(i + 1))} className={BOTAO_PRINCIPAL}>
            {i === 0 ? "Começar" : ultimo ? "Concluir" : "Próximo"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
