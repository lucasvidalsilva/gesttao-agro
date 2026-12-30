import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { buscarPainel, type Painel } from "@/features/historico/consultas";
import { requireAuth } from "@/lib/auth-utils";
import { ehFinal } from "@/lib/etapas";
import { formatDiaPorExtenso, formatMesAtual, formatMoeda, formatMomento } from "@/utils/format";

export const metadata = {
  title: "Painel | Gestão Agro",
  description: "O que precisa de atenção nos projetos",
};

const PENDENTES_NA_TELA = 6;
const ALTURA_DA_BARRA = 240;

const dias = (n: number) => (n === 1 ? "1 dia" : `${n} dias`);

/** A frase do topo diz o que fazer primeiro. */
function manchete(p: Painel) {
  const pendentes = p.pendentes.length;
  if (pendentes > 0) {
    const maior = p.pendentes[0].dias;
    return {
      titulo: pendentes === 1 ? "1 projeto parado por pendência" : `${pendentes} projetos parados por pendência`,
      detalhe: maior === 0 ? "Entraram em pendência hoje." : `${pendentes === 1 ? "Espera" : "O mais antigo espera"} há ${dias(maior)}.`,
      acao: "Resolver pendências",
      href: "#pendencias",
    };
  }
  if (p.totalEmAberto === 0) {
    return { titulo: "Nenhum projeto em aberto", detalhe: "Cadastre um projeto para começar.", acao: "Abrir projetos", href: "/projetos" };
  }
  return {
    titulo: "Nenhum projeto com pendência",
    detalhe: p.parados[0] ? `${p.parados[0].nome} está há ${dias(p.parados[0].dias)} na mesma etapa.` : "Nada parado de um dia para o outro.",
    acao: "Abrir projetos",
    href: "/projetos",
  };
}

export default async function PainelPage() {
  await requireAuth();
  const p = await buscarPainel();
  const topo = manchete(p);
  const maiorEtapa = Math.max(1, ...p.etapas.map((e) => e.total));
  const maiorCarteira = Math.max(1, ...p.equipe.map((u) => u.emAberto));

  return (
    <div className="space-y-5">
      <section className="cena flex min-h-[300px] flex-wrap items-end justify-between gap-6 overflow-hidden rounded-2xl px-5 py-6 text-white md:px-8 md:py-8">
        <div className="flex max-w-[440px] flex-col self-stretch">
          <p className="text-[#dce8df] first-letter:uppercase">{formatDiaPorExtenso(new Date())}</p>
          <h1 className="mb-3 mt-2 text-balance text-[34px] font-semibold leading-[1.04] tracking-[-0.035em] md:text-[44px]">{topo.titulo}</h1>
          <p className="mb-6 text-[#dce8df]">{topo.detalhe}</p>
          <Link
            href={topo.href}
            className="mt-auto inline-flex min-h-12 items-center self-start rounded-full bg-acao px-6 font-semibold text-acao-texto hover:bg-acao-forte focus-visible:outline-white"
          >
            {topo.acao}
          </Link>
        </div>
        <dl className="cena-vidro flex w-full flex-wrap rounded-xl border border-white/20 md:w-auto md:flex-nowrap md:self-start">
          <Numero titulo="Em aberto" valor={p.totalEmAberto} nota={p.admin ? "na consultoria" : "com você"} />
          <Numero titulo="Comissão a receber" valor={formatMoeda(p.comissaoAReceber)} nota="com valor definido" />
          <Numero
            titulo={`Paga em ${formatMesAtual()}`}
            valor={formatMoeda(p.comissaoNoMes)}
            nota={`${p.pagosNoMes} ${p.pagosNoMes === 1 ? "projeto" : "projetos"}`}
          />
        </dl>
      </section>

      <div className="grid gap-5 xl:grid-cols-12">
        <Bloco id="pendencias" titulo="Pendências para resolver" className="xl:col-span-7" href="/projetos" rotulo="Abrir o quadro de projetos">
          {p.pendentes.length === 0 && <Vazio>Nenhuma pendência.</Vazio>}
          <ul className="divide-y divide-border">
            {p.pendentes.slice(0, PENDENTES_NA_TELA).map((x) => (
              <li key={x.id}>
                <Link href={`/projetos?projeto=${x.id}`} className="-mx-3 grid grid-cols-[54px_1fr] items-center gap-3 rounded-xl px-3 py-3 hover:bg-surface-secondary sm:grid-cols-[54px_1fr_auto] sm:gap-4">
                  <span className="grid h-[50px] place-content-center rounded-xl bg-acao text-center font-bold leading-none text-acao-texto">
                    {x.dias === 0 ? (
                      <span className="text-sm">hoje</span>
                    ) : (
                      <>
                        <span className="text-xl leading-none">{x.dias}</span>
                        <span className="mt-0.5 text-[11.5px] font-semibold">{x.dias === 1 ? "dia" : "dias"}</span>
                      </>
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{x.nome}</span>
                    <span className="line-clamp-2 text-sm text-text-secondary">{x.observacao || "Sem observação"}</span>
                    <span className="block truncate text-sm text-text-secondary sm:hidden">
                      {x.cliente.nome}
                      {p.admin && `, com ${x.responsavel.name}`}
                    </span>
                  </span>
                  <span className="hidden max-w-[190px] text-right text-sm text-text-secondary sm:block">
                    <span className="block truncate">{x.cliente.nome}</span>
                    {p.admin && <span className="block truncate">com {x.responsavel.name}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {p.pendentes.length > PENDENTES_NA_TELA && (
            <Link href="/projetos" className="mt-2 inline-block py-2 text-sm font-semibold text-brand-700 hover:underline">
              Mais {p.pendentes.length - PENDENTES_NA_TELA} no quadro de projetos
            </Link>
          )}
        </Bloco>

        <Bloco titulo="Projetos por etapa" className="xl:col-span-5" href="/projetos" rotulo="Abrir o quadro de projetos">
          <ul className="mt-3 flex gap-1 overflow-x-auto px-1 pb-1 sm:gap-3">
            {p.etapas.map((e) => (
              <li key={e.id} className="flex min-w-[42px] flex-1 sm:min-w-[52px] flex-col text-center">
                <span className="flex flex-col items-center justify-end" style={{ height: ALTURA_DA_BARRA + 34 }}>
                  <span className="mb-1.5 text-[17px] font-semibold">{e.total}</span>
                  <span
                    aria-hidden="true"
                    className={`w-full max-w-[46px] rounded-[13px] ${e.tipo === "PENDENCIA" ? "bg-acao" : ehFinal(e.tipo) ? "bg-quieto" : "bg-massa"}`}
                    style={{ height: e.total === 0 ? 3 : Math.max(14, (e.total / maiorEtapa) * ALTURA_DA_BARRA) }}
                  />
                </span>
                <span className="-mx-1 mt-2 line-clamp-2 min-h-8 text-[11px] leading-tight text-text-secondary sm:text-xs" title={e.nome}>
                  {e.nome}
                </span>
              </li>
            ))}
          </ul>
        </Bloco>

        <section className={`rounded-2xl bg-barra p-5 text-white sm:p-6 ${p.admin ? "xl:col-span-4" : "xl:col-span-6"}`}>
          <h2 className="mb-3 text-[19px] font-semibold tracking-tight">Mais tempo na mesma etapa</h2>
          {p.parados.length === 0 && <p className="text-sm text-barra-texto">Nenhum projeto parado de um dia para o outro.</p>}
          <ul>
            {p.parados.map((x) => (
              <li key={x.id} className="border-t border-barra-linha">
                <Link href={`/projetos?projeto=${x.id}`} className="-mx-3 flex items-baseline justify-between gap-3 rounded-xl px-3 py-3 hover:bg-white/5">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{x.nome}</span>
                    <span className="block truncate text-sm text-barra-texto">
                      {x.etapa.nome}
                      {p.admin && `, com ${x.responsavel.name}`}
                    </span>
                  </span>
                  <span className="shrink-0 text-[22px] font-semibold">
                    {x.dias} <span className="text-[13px] font-medium text-barra-texto">{x.dias === 1 ? "dia" : "dias"}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {p.admin && (
          <Bloco titulo="Carteira da equipe" className="xl:col-span-4">
            <ul className="space-y-1">
              {p.equipe.map((u) => (
                <li key={u.id}>
                  <Link href={`/projetos?collaboratorId=${u.id}`} className="-mx-3 block rounded-xl px-3 py-2 hover:bg-surface-secondary">
                    <span className="mb-1.5 flex items-baseline justify-between gap-3">
                      <span className="truncate font-medium">{u.name}</span>
                      <span className="shrink-0 text-sm text-text-secondary">
                        {u.emAberto} em aberto{u.pendentes > 0 && `, ${u.pendentes} com pendência`}
                      </span>
                    </span>
                    <span aria-hidden="true" className="flex h-[22px] gap-[3px]">
                      {u.emAberto === 0 && <span className="h-full w-1 rounded-full bg-quieto" />}
                      {u.emAberto > u.pendentes && (
                        <span className="rounded-lg bg-massa" style={{ width: `${((u.emAberto - u.pendentes) / maiorCarteira) * 100}%` }} />
                      )}
                      {u.pendentes > 0 && <span className="rounded-lg bg-acao" style={{ width: `${(u.pendentes / maiorCarteira) * 100}%` }} />}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-3 flex gap-5 text-[13px] text-text-secondary">
              <span className="flex items-center gap-1.5"><span className="h-[11px] w-[11px] rounded bg-massa" />Andando</span>
              <span className="flex items-center gap-1.5"><span className="h-[11px] w-[11px] rounded bg-acao" />Com pendência</span>
            </p>
          </Bloco>
        )}

        <Bloco titulo="Últimas mudanças" className={p.admin ? "xl:col-span-4" : "xl:col-span-6"}>
          {p.eventos.length === 0 && <Vazio>Nada registrado ainda.</Vazio>}
          <ul className="divide-y divide-border">
            {p.eventos.map((e) => (
              <li key={e.id}>
                <Link href={`/projetos?projeto=${e.projeto?.id}`} className="-mx-3 block rounded-xl px-3 py-2.5 hover:bg-surface-secondary">
                  <span className="block truncate font-semibold">{e.projeto?.nome}</span>
                  <span className="line-clamp-2 text-sm">{e.descricao}</span>
                  <span className="mt-0.5 block text-[13px] text-text-secondary">
                    {e.user.name}, {formatMomento(e.createdAt)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Bloco>
      </div>
    </div>
  );
}

function Numero({ titulo, valor, nota }: { titulo: string; valor: number | string; nota: string }) {
  return (
    <div className="flex-1 basis-[40%] px-4 py-3.5 md:basis-auto md:px-5 md:not-first:border-l md:not-first:border-white/15">
      <dt className="whitespace-nowrap text-[13px] text-[#dce8df]">{titulo}</dt>
      <dd className="whitespace-nowrap text-[19px] font-semibold tracking-tight md:text-[23px]">{valor}</dd>
      <dd className="whitespace-nowrap text-xs text-[#dce8df]">{nota}</dd>
    </div>
  );
}

interface BlocoProps {
  titulo: string;
  className?: string;
  id?: string;
  href?: string;
  rotulo?: string;
  children: React.ReactNode;
}

function Bloco({ titulo, className = "", id, href, rotulo, children }: BlocoProps) {
  return (
    <section id={id} className={`min-w-0 scroll-mt-24 rounded-2xl bg-surface p-5 shadow-sm sm:p-6 ${className}`}>
      <div className="mb-2 flex min-h-10 items-center justify-between gap-3">
        <h2 className="text-[19px] font-semibold tracking-tight">{titulo}</h2>
        {href && (
          <Link href={href} aria-label={rotulo} className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-border hover:bg-surface-secondary">
            <ArrowUpRight className="h-5 w-5" strokeWidth={1.7} />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

const Vazio = ({ children }: { children: React.ReactNode }) => <p className="py-3 text-sm text-text-secondary">{children}</p>;
