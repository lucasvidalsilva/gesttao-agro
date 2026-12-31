import { TAMANHO_MAXIMO_MB } from "@/lib/arquivos";
import { SEM_RESPOSTA } from "@/lib/regra";

export const ACEITOS = ".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx";

/** Envia um arquivo e devolve null, ou a frase que explica por que não foi. */
export async function enviarArquivo(file: File, campos: Record<string, string | undefined>): Promise<string | null> {
  if (file.size > TAMANHO_MAXIMO_MB * 1024 * 1024) {
    const mb = (file.size / 1024 / 1024).toFixed(1).replace(".", ",");
    return `Este arquivo tem ${mb} MB e o limite é ${TAMANHO_MAXIMO_MB} MB. Envie uma versão menor ou divida em partes.`;
  }
  const corpo = new FormData();
  corpo.append("file", file);
  Object.entries(campos).forEach(([nome, valor]) => valor && corpo.append(nome, valor));

  try {
    const r = await fetch("/api/upload", { method: "POST", body: corpo });
    if (r.ok) return null;
    const { error } = await r.json().catch(() => ({ error: undefined }));
    return error ?? "O arquivo não foi enviado. Tente de novo.";
  } catch {
    return SEM_RESPOSTA;
  }
}
