import Link from "next/link";
import { TelaDeAviso } from "@/components/ui/TelaDeAviso";
import { BOTAO_PRINCIPAL } from "@/components/ui/Janela";

export default function NaoEncontrado() {
  return (
    <TelaDeAviso titulo="Esta página não existe" texto="O endereço pode ter sido digitado errado ou a página mudou de lugar.">
      <Link href="/projetos" className={BOTAO_PRINCIPAL}>Ir para os projetos</Link>
    </TelaDeAviso>
  );
}
