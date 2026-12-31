import Link from "next/link";
import { TelaDeAviso } from "@/components/ui/TelaDeAviso";
import { BOTAO_PRINCIPAL } from "@/components/ui/Janela";

export default function NaoEncontrado() {
  return (
    <TelaDeAviso
      titulo="Não achamos esta página"
      texto="O link pode estar errado, ou o cadastro é de outra pessoa. Só o responsável e o administrador abrem o cadastro completo."
    >
      <Link href="/clientes" className={BOTAO_PRINCIPAL}>Ver clientes</Link>
    </TelaDeAviso>
  );
}
