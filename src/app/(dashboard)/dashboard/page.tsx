import Link from "next/link";
import { AlertTriangle, ChevronRight } from "lucide-react";
import { buscarPainel, type Painel } from "@/features/historico/consultas";
import { requireAuth } from "@/lib/auth-utils";
import { corDaEtapa } from "@/lib/etapas";
import { formatMoeda, formatMomento } from "@/utils/format";

export const metadata = {
  title: "Painel | Gestão Agro",
  description: "O que precisa de atenção nos projetos",
};

const PENDENTES_NA_TELA = 6;

export default async function PainelPage() {
  await requireAuth();
  const p = await buscarPainel();
  const maior = Math.max(1, ...p.etapas.map((e) => e.total));

  return (
    <div className="space-y-4 sm:space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-text-primary">Painel</h1>
        <p className="mt-1 text-sm text-text-secondary">{p.admin ? "Todos os projetos da consultoria" : "Os projetos sob sua responsabilidade"}</p>
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Numero titulo="Em aberto" valor={p.totalEmAberto} />
        <Numero titulo="Com pendência" valor={p.pendentes.length} />
        <Numero titulo="Comissão a receber" valor={formatMoeda(p.comissaoAReceber)} nota="Projetos em aberto com valor definido" />
        <Numero
          titulo="Comissão paga no mês"
          valor={formatMoeda(p.comissaoNoMes)}
          nota={`${p.pagosNoMes} ${p.pagosNoMes === 1 ? "projeto pago" : "projetos pagos"}`}
        />
      </dl>

      <div className="grid gap-4 sm:gap-6 xl:grid-cols-2">
        <Bloco titulo="Pendências para resolver">
          <Projetos lista={p.pendentes.slice(0, PENDENTES_NA_TELA)} admin={p.admin} vazio="Nenhuma pendência." />
          {p.pendentes.length > PENDENTES_NA_TELA && (
            <Link href="/projetos" className="block px-4 py-3 text-sm font-medium text-brand-700 hover:underline sm:px-6">
              Mais {p.pendentes.length - PENDENTES_NA_TELA} no quadro de projetos
            </Link>
          )}
        </Bloco>
        <Bloco titulo="Há mais tempo na mesma etapa">
          <Projetos lista={p.parados} admin={p.admin} vazio="Nenhum projeto parado de um dia para o outro." />
        </Bloco>
      </div>

      <div className={`grid gap-4 sm:gap-6 ${p.admin ? "xl:grid-cols-2" : ""}`}>
        <Bloco titulo="Projetos por etapa">
          <ul className="space-y-3 px-4 py-4 sm:px-6">
            {p.etapas.map((e) => (
              <li key={e.id} className="grid grid-cols-[8rem_1fr_2rem] items-center gap-3 text-sm sm:grid-cols-[10rem_1fr_2rem]">
                <span className="truncate text-text-secondary" title={e.nome}>{e.nome}</span>
                <span className="h-2.5" aria-hidden="true">
                  {e.total > 0 && (
                    <span className={`block h-full rounded-r ${corDaEtapa(e.cor).ponto}`} style={{ width: `${(e.total / maior) * 100}%` }} />
                  )}
                </span>
                <span className="text-right font-semibold tabular-nums text-text-primary">{e.total}</span>
              </li>
            ))}
          </ul>
        </Bloco>

        {p.admin && (
          <Bloco titulo="Carteira da equipe">
            <ul className="divide-y divide-border">
              {p.equipe.map((u) => (
                <li key={u.id}>
                  <Link href={`/projetos?collaboratorId=${u.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-secondary sm:px-6">
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-text-primary">{u.name}</span>
                    <span className="shrink-0 text-right text-sm text-text-secondary">
                      {u.emAberto} em aberto
                      {u.pendentes > 0 && <span className="block text-xs">{u.pendentes} com pendência</span>}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-text-tertiary" />
                  </Link>
                </li>
              ))}
            </ul>
          </Bloco>
        )}
      </div>

      <Bloco titulo="Últimas mudanças">
        {p.eventos.length === 0 && <Vazio>Nada registrado ainda.</Vazio>}
        <ul className="divide-y divide-border">
          {p.eventos.map((e) => (
            <li key={e.id}>
              <Link href={`/projetos?projeto=${e.projeto?.id}`} className="block px-4 py-3 hover:bg-surface-secondary sm:px-6">
                <span className="block text-sm font-medium text-text-primary">{e.projeto?.nome}</span>
                <span className="block text-sm text-text-secondary">{e.descricao}</span>
                <span className="mt-0.5 block text-xs text-text-secondary">
                  {e.user.name}, {formatMomento(e.createdAt)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Bloco>
    </div>
  );
}

function Numero({ titulo, valor, nota }: { titulo: string; valor: number | string; nota?: string }) {
  return (
    <div className="flex flex-col rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-5">
      <dt className="text-sm text-text-secondary">{titulo}</dt>
      <dd className="mt-1 break-words text-xl font-bold text-text-primary sm:text-2xl">{valor}</dd>
      {nota && <dd className="mt-1 text-xs text-text-secondary">{nota}</dd>}
    </div>
  );
}

function Bloco({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
      <h2 className="border-b border-border px-4 py-3.5 text-base font-semibold text-text-primary sm:px-6">{titulo}</h2>
      {children}
    </section>
  );
}

const Vazio = ({ children }: { children: React.ReactNode }) => (
  <p className="px-4 py-6 text-sm text-text-secondary sm:px-6">{children}</p>
);

const tempo = (dias: number) => (dias === 0 ? "hoje" : dias === 1 ? "há 1 dia" : `há ${dias} dias`);

function Projetos({ lista, admin, vazio }: { lista: Painel["pendentes"]; admin: boolean; vazio: string }) {
  if (lista.length === 0) return <Vazio>{vazio}</Vazio>;
  return (
    <ul className="divide-y divide-border">
      {lista.map((p) => (
        <li key={p.id}>
          <Link href={`/projetos?projeto=${p.id}`} className="flex items-start gap-3 px-4 py-3 hover:bg-surface-secondary sm:px-6">
            {p.etapa.tipo === "PENDENCIA" && <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-text-primary">{p.nome}</span>
              <span className="block truncate text-xs text-text-secondary">
                {p.cliente.nome}
                {admin && `, com ${p.responsavel.name}`}
              </span>
              {p.etapa.tipo === "PENDENCIA" && p.observacao && (
                <span className="mt-1 line-clamp-2 text-sm text-text-secondary">{p.observacao}</span>
              )}
            </span>
            <span className="max-w-[40%] shrink-0 text-right text-xs text-text-secondary">
              <span className="block truncate">{p.etapa.nome}</span>
              <span className="block font-semibold text-text-primary">{tempo(p.dias)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
