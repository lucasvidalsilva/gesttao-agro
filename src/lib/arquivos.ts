/** A Vercel recusa corpo de requisição acima de 4,5 MB. */
export const TAMANHO_MAXIMO_MB = 4;

const ZIP = [0x50, 0x4b, 0x03, 0x04];
const OFFICE_ANTIGO = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

const FORMATOS: Record<string, { mime: string; confere: (b: Uint8Array) => boolean }> = {
  pdf: { mime: "application/pdf", confere: (b) => comeca(b, [0x25, 0x50, 0x44, 0x46, 0x2d]) },
  jpg: { mime: "image/jpeg", confere: (b) => comeca(b, [0xff, 0xd8, 0xff]) },
  png: { mime: "image/png", confere: (b) => comeca(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) },
  webp: { mime: "image/webp", confere: (b) => comeca(b, texto("RIFF")) && comeca(b.subarray(8), texto("WEBP")) },
  doc: { mime: "application/msword", confere: (b) => comeca(b, OFFICE_ANTIGO) },
  xls: { mime: "application/vnd.ms-excel", confere: (b) => comeca(b, OFFICE_ANTIGO) },
  docx: {
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    confere: (b) => comeca(b, ZIP) && contem(b, "word/"),
  },
  xlsx: {
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    confere: (b) => comeca(b, ZIP) && contem(b, "xl/"),
  },
};

function texto(valor: string): number[] {
  return [...valor].map((c) => c.charCodeAt(0));
}

function comeca(bytes: Uint8Array, assinatura: number[]): boolean {
  return assinatura.every((valor, i) => bytes[i] === valor);
}

function contem(bytes: Uint8Array, trecho: string): boolean {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).includes(trecho);
}

/**
 * Descobre o tipo pela extensão e confirma pelo conteúdo. O tipo informado pelo
 * navegador é ignorado. Não substitui antivírus.
 */
export function identificarArquivo(nome: string, bytes: Uint8Array): { extensao: string; mime: string } | null {
  let extensao = nome.split(".").pop()?.toLowerCase() ?? "";
  if (extensao === "jpeg") extensao = "jpg";
  if (!Object.hasOwn(FORMATOS, extensao)) return null;
  const formato = FORMATOS[extensao];
  return formato.confere(bytes) ? { extensao, mime: formato.mime } : null;
}
