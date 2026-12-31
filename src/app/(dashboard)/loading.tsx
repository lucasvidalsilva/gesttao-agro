import { Loader2 } from "lucide-react";

/** Aparece na hora do clique, enquanto a próxima tela carrega. */
export default function Carregando() {
  return (
    <div role="status" className="space-y-6">
      <p className="flex items-center gap-2.5 text-[15px] font-medium text-text-secondary">
        <Loader2 className="h-5 w-5 animate-spin" />
        Carregando...
      </p>
      <div aria-hidden="true" className="animate-pulse space-y-5">
        <div className="h-8 w-52 rounded-xl bg-surface-tertiary" />
        <div className="grid gap-4 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-64 rounded-2xl bg-surface" />
          ))}
        </div>
      </div>
    </div>
  );
}
