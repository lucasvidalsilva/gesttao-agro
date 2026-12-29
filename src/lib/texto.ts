export const semAcento = (texto: string) =>
  texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/**
 * Todas as palavras do termo precisam aparecer nos textos, sem ligar para acento ou ordem.
 * Termo só de números, como CPF ou telefone, procura nos números, com ou sem pontuação.
 */
export function combina(termo: string, textos: (string | null)[], numeros: (string | null)[] = []): boolean {
  const alvo = semAcento(textos.filter(Boolean).join(" "));
  if (semAcento(termo).split(/\s+/).every((palavra) => alvo.includes(palavra))) return true;
  const digitos = termo.replace(/\D/g, "");
  if (digitos.length < 3 || /[^\d\s.\-/()+]/.test(termo)) return false;
  return numeros.some((n) => n?.replace(/\D/g, "").includes(digitos));
}
