import "server-only";
import { supabaseAdmin } from "@/lib/supabase/servidor";

/** Bucket privado. O acesso passa sempre pela rota de download, que confere a permissão. */
const BUCKET = "documentos";

export async function guardarArquivo(caminho: string, bytes: Uint8Array, mime: string): Promise<void> {
  const { error } = await supabaseAdmin()
    .storage.from(BUCKET)
    .upload(caminho, bytes, { contentType: mime, upsert: false });
  if (error) throw new Error(`Falha ao guardar arquivo: ${error.message}`);
}

export async function lerArquivo(caminho: string): Promise<Blob | null> {
  const { data, error } = await supabaseAdmin().storage.from(BUCKET).download(caminho);
  if (error) {
    console.error("Falha ao ler arquivo do storage:", error.message);
    return null;
  }
  return data;
}

export async function apagarArquivo(caminho: string): Promise<void> {
  const { error } = await supabaseAdmin().storage.from(BUCKET).remove([caminho]);
  if (error) console.error("Falha ao apagar arquivo do storage:", error.message);
}
