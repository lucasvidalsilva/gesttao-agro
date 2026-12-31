import { useId } from "react";

/** Folha cortada por sulcos de plantio. */
export function Sinal({ className }: { className?: string }) {
  // Um id por desenho: repetido, a folha some quando a primeira da página está escondida (menu no celular).
  const sulcos = useId();
  return (
    <svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true" className={className}>
      <mask id={sulcos}>
        <path fill="#fff" d="M3 29C1 12 11 3 30 2c0 18-9 29-27 27z" />
        <path fill="none" stroke="#000" strokeWidth="2.1" d="M2 30Q7 14 18 2M2 30 31 1M2 30Q18 25 30 14" />
      </mask>
      <path mask={`url(#${sulcos})`} d="M0 0h32v32H0z" />
    </svg>
  );
}
