"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FolderKanban, Search, User } from "lucide-react";
import { buscarGeral, type ResultadoBusca } from "@/features/busca/actions";
import { corDaEtapa } from "@/lib/etapas";
import { formatTelefone } from "@/utils/format";

type Resposta = { termo: string; dados: ResultadoBusca | null };

export function Busca() {
  const router = useRouter();
  const [termo, setTermo] = useState("");
  const [aberta, setAberta] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const [resposta, setResposta] = useState<Resposta | null>(null);
  const procurado = termo.trim();

  useEffect(() => {
    if (procurado.length < 2) return;
    let valeu = true;
    const espera = setTimeout(async () => {
      const dados = await buscarGeral(procurado).catch(() => null);
      if (valeu) {
        setResposta({ termo: procurado, dados });
        setAtivo(0);
      }
    }, 250);
    return () => {
      valeu = false;
      clearTimeout(espera);
    };
  }, [procurado]);

  const pronta = resposta?.termo === procurado ? resposta : null;
  const opcoes = [
    ...(pronta?.dados?.projetos ?? []).map((p) => ({
      id: p.id,
      href: `/projetos?projeto=${p.id}`,
      Icone: FolderKanban,
      titulo: p.nome,
      detalhe: p.cliente,
      etapa: p.etapa,
    })),
    ...(pronta?.dados?.clientes ?? []).map((c) => ({
      id: c.id,
      href: c.completo ? `/clientes/${c.id}` : `/clientes?cliente=${c.id}`,
      Icone: User,
      titulo: c.nome,
      detalhe: c.telefone ? formatTelefone(c.telefone) : "Cliente",
      etapa: null,
    })),
  ];
  const visivel = aberta && procurado.length >= 2;

  function ir(href: string) {
    setAberta(false);
    setTermo("");
    router.push(href);
  }

  return (
    <div data-guia="busca" className="relative min-w-0 max-w-md flex-1">
      <Search className="absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-text-secondary" />
      <input
        type="search"
        role="combobox"
        aria-label="Buscar projetos e clientes"
        aria-expanded={visivel}
        aria-controls="resultados-busca"
        aria-activedescendant={visivel && opcoes[ativo] ? `busca-${opcoes[ativo].id}` : undefined}
        autoComplete="off"
        maxLength={100}
        placeholder="Buscar projeto ou cliente"
        value={termo}
        onChange={(e) => {
          setTermo(e.target.value);
          setAberta(true);
        }}
        onFocus={() => setAberta(true)}
        onBlur={() => setAberta(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setAberta(false);
          if (!visivel || opcoes.length === 0) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setAtivo((ativo + (e.key === "ArrowDown" ? 1 : opcoes.length - 1)) % opcoes.length);
          }
          if (e.key === "Enter") ir(opcoes[ativo].href);
        }}
        className="h-10 w-full truncate rounded-full bg-surface pl-11 pr-4 text-[15px] text-text-primary shadow-sm placeholder:text-text-secondary focus:outline-none focus:ring-2 focus:ring-brand-400 lg:h-12"
      />

      {visivel && (
        <div
          // Mantém o foco no campo para o clique chegar antes de a lista fechar.
          onMouseDown={(e) => e.preventDefault()}
          className="fixed inset-x-4 top-[60px] z-40 max-h-[70dvh] overflow-y-auto rounded-2xl border border-border bg-surface p-2 shadow-2xl sm:absolute sm:inset-x-0 sm:top-14"
        >
          <ul id="resultados-busca" role="listbox" aria-label="Resultados">
            {opcoes.map((o, i) => (
              <li
                key={o.id}
                id={`busca-${o.id}`}
                role="option"
                aria-selected={i === ativo}
                onClick={() => ir(o.href)}
                onMouseEnter={() => setAtivo(i)}
                className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 ${i === ativo ? "bg-surface-tertiary" : ""}`}
              >
                <o.Icone className="h-4 w-4 shrink-0 text-text-tertiary" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-text-primary">{o.titulo}</span>
                  <span className="block truncate text-xs text-text-secondary">{o.detalhe}</span>
                </span>
                {o.etapa && (
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${corDaEtapa(o.etapa.cor).fundo} ${corDaEtapa(o.etapa.cor).texto}`}>
                    {o.etapa.nome}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <p role="status" className="px-3 py-2 text-xs text-text-secondary empty:hidden">
            {!pronta
              ? "Buscando..."
              : !pronta.dados
                ? "Não foi possível buscar. Tente de novo."
                : opcoes.length === 0
                  ? "Nada encontrado."
                  : pronta.dados.temMais && "Há mais resultados. Continue digitando."}
          </p>
        </div>
      )}
    </div>
  );
}
