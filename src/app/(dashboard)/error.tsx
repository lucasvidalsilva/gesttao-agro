"use client";

import { useEffect } from "react";
import { RotateCcw } from "lucide-react";
import { TelaDeAviso } from "@/components/ui/TelaDeAviso";
import { BOTAO_PRINCIPAL } from "@/components/ui/Janela";

export default function Erro({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);

  return (
    <TelaDeAviso titulo="Esta tela não abriu" texto="Nada do que você salvou se perdeu. Tente de novo. Se continuar, avise o administrador.">
      <button type="button" onClick={() => retry()} className={BOTAO_PRINCIPAL}>
        <RotateCcw className="h-4 w-4" />
        Tentar de novo
      </button>
    </TelaDeAviso>
  );
}
