"use client";

import { useState } from "react";
import { confirmarMfa, entrar } from "@/features/sessao/actions";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { Sinal } from "@/components/layout/Marca";
import { SEM_RESPOSTA } from "@/lib/regra";

const CAMPO =
  "h-12 w-full rounded-xl border border-border-strong bg-surface px-4 text-text-primary placeholder:text-text-tertiary focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200 disabled:opacity-60";

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [abrindo, setAbrindo] = useState(false);

  // Estados do MFA
  const [mfaCode, setMfaCode] = useState("");
  const [showMfa, setShowMfa] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const result = showMfa
        ? await confirmarMfa(mfaCode)
        : await entrar({ email, senha: password });

      if (result.mfa) {
        setShowMfa(true);
      } else if (!result.success) {
        setError(result.error ?? SEM_RESPOSTA);
      } else {
        // Continua carregando até a próxima tela aparecer.
        setAbrindo(true);
        router.replace("/projetos");
        return;
      }
    } catch {
      setError(SEM_RESPOSTA);
    }
    setLoading(false);
  }

  return (
    <div className="flex min-h-dvh flex-col bg-surface lg:flex-row">
      {loading && (
        <div aria-hidden="true" className="fixed inset-x-0 top-0 z-10 h-1.5 overflow-hidden bg-brand-100">
          <div className="barra-andando h-full w-1/3 rounded-full bg-brand-500" />
        </div>
      )}
      <div
        className="relative flex h-44 shrink-0 flex-col bg-barra bg-cover bg-[center_38%] p-6 text-white lg:h-auto lg:w-[56%] lg:justify-between lg:bg-center lg:p-12"
        style={{ backgroundImage: "linear-gradient(180deg, rgba(20,50,36,.88), rgba(20,50,36,.12) 45%, rgba(20,50,36,.82)), url(/lavoura-entrada.jpg)" }}
      >
        <div className="flex items-center gap-3 text-xl font-bold tracking-tight">
          <Sinal className="h-8 w-8 text-acao" />
          Gestão Agro
        </div>
        <p className="hidden max-w-[520px] text-balance text-[44px] font-semibold leading-[1.06] tracking-[-0.035em] lg:block">
          Cada projeto de crédito rural, da proposta ao pagamento.
        </p>
      </div>

      <main className="flex flex-1 flex-col justify-center px-6 py-10 lg:px-16">
        <div className="mx-auto w-full max-w-[400px]">
          <h1 className="text-[32px] font-semibold leading-tight tracking-tight text-text-primary">{showMfa ? "Confirme que é você" : "Entrar"}</h1>
          <p className="mb-8 mt-2 text-text-secondary">
            {showMfa ? "Digite o código de 6 números do seu aplicativo de autenticação." : "Use o e-mail e a senha que o administrador criou para você."}
          </p>

          <form onSubmit={handleSubmit} className="space-y-5">
            {!showMfa ? (
              <>
                <div className="space-y-2">
                  <label htmlFor="email" className="block text-sm font-semibold text-text-primary">E-mail</label>
                  <input
                    id="email"
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    disabled={loading}
                    className={CAMPO}
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="password" className="block text-sm font-semibold text-text-primary">Senha</label>
                  <div className="relative">
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      disabled={loading}
                      className={`${CAMPO} pr-13`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? "Esconder senha" : "Mostrar senha"}
                      disabled={loading}
                      className="absolute right-1 top-1 grid h-10 w-11 place-items-center rounded-lg text-text-secondary hover:text-text-primary"
                    >
                      {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="space-y-2">
                <label htmlFor="mfaCode" className="block text-sm font-semibold text-text-primary">Código</label>
                <input
                  id="mfaCode"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ""))}
                  required
                  disabled={loading}
                  autoFocus
                  className={`${CAMPO} text-center text-xl font-semibold tracking-[0.4em]`}
                />
              </div>
            )}

            {error && (
              <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
            )}

            <p role="status" className="sr-only">{abrindo ? "Entrada confirmada. Abrindo seus projetos." : ""}</p>

            <button
              type="submit"
              disabled={loading}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-acao font-semibold text-acao-texto hover:bg-acao-forte disabled:cursor-default"
            >
              {loading && <Loader2 className="h-5 w-5 animate-spin" />}
              {abrindo ? "Abrindo seus projetos..." : loading ? "Conferindo..." : showMfa ? "Confirmar" : "Entrar"}
            </button>

            {showMfa && (
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setShowMfa(false);
                  setMfaCode("");
                }}
                className="block w-full py-2 text-center text-sm font-medium text-text-secondary hover:text-text-primary"
              >
                Voltar
              </button>
            )}
          </form>
        </div>
      </main>
    </div>
  );
}
