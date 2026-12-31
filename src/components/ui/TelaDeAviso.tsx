import { Sinal } from "@/components/layout/Marca";

/** Ocupa a tela quando ela não pode ser mostrada, sempre com uma saída. */
export function TelaDeAviso({ titulo, texto, children }: { titulo: string; texto: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center px-4 text-center">
      <Sinal className="h-12 w-12 text-brand-500" />
      <h1 className="mt-5 text-balance text-2xl font-semibold tracking-tight text-text-primary">{titulo}</h1>
      <p className="mb-6 mt-2 max-w-md text-pretty text-text-secondary">{texto}</p>
      {children}
    </div>
  );
}
