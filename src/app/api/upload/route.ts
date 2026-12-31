import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { clientesCompletos, podeEscrever, projetosVisiveis } from "@/lib/permissoes";
import { apagarArquivo, guardarArquivo } from "@/lib/storage";
import { identificarArquivo, TAMANHO_MAXIMO_MB } from "@/lib/arquivos";
import { dentroDoLimite } from "@/lib/rate-limit";
import { SEM_SESSAO, SO_CONSULTA } from "@/lib/regra";

function erro(mensagem: string, status: number) {
  return NextResponse.json({ error: mensagem }, { status });
}

function campo(formData: FormData, nome: string): string | null {
  const valor = formData.get(nome);
  return typeof valor === "string" && valor ? valor : null;
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session) return erro(SEM_SESSAO, 401);
  if (!podeEscrever(session.user)) return erro(SO_CONSULTA, 403);

  if (!(await dentroDoLimite(`upload:${session.user.id}`, { janelaMs: 60_000, maximo: 10 }))) {
    return erro("Limite de 10 envios por minuto. Tente de novo em instantes.", 429);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return erro("Envio inválido", 400);
  }

  const file = formData.get("file");
  const projetoId = campo(formData, "projetoId");
  const clienteId = campo(formData, "clienteId");
  const checklistItemId = campo(formData, "checklistItemId");
  let tipoDocumentoId = campo(formData, "tipoDocumentoId");

  if (!(file instanceof File)) return erro("Nenhum arquivo enviado", 400);
  if (file.size > TAMANHO_MAXIMO_MB * 1024 * 1024) {
    return erro(`Arquivo muito grande. Máximo: ${TAMANHO_MAXIMO_MB} MB`, 400);
  }
  if (!projetoId === !clienteId) return erro("Informe um projeto ou um cliente", 400);

  // A mesma resposta para "não existe" e "não é seu" evita revelar o que existe.
  if (projetoId) {
    const projeto = await prisma.projeto.findFirst({
      where: { AND: [{ id: projetoId }, projetosVisiveis(session.user)] },
      select: { id: true },
    });
    if (!projeto) return erro("Projeto não encontrado", 404);
  } else {
    const cliente = await prisma.cliente.findFirst({
      where: { AND: [{ id: clienteId! }, clientesCompletos(session.user)] },
      select: { id: true },
    });
    if (!cliente) return erro("Cliente não encontrado", 404);
  }

  if (checklistItemId) {
    const item = await prisma.documentoChecklist.findFirst({
      where: { id: checklistItemId, projetoId: projetoId ?? "" },
      select: { tipoDocumentoId: true, documento: { select: { id: true } } },
    });
    if (!item) return erro("Item do checklist não encontrado", 404);
    if (item.documento) return erro("Este item já tem um documento", 409);
    tipoDocumentoId = item.tipoDocumentoId;
  }

  if (tipoDocumentoId && !checklistItemId) {
    const tipo = await prisma.tipoDocumento.findFirst({ where: { id: tipoDocumentoId, ativo: true } });
    if (!tipo) return erro("Tipo de documento não encontrado", 404);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const formato = identificarArquivo(file.name, bytes);
  if (!formato) return erro("Não conseguimos ler este arquivo. Envie em PDF, imagem (JPG, PNG), Word ou Excel.", 400);

  const pasta = projetoId ? `projetos/${projetoId}` : `clientes/${clienteId}`;
  const caminho = `${pasta}/${randomUUID()}.${formato.extensao}`;

  try {
    await guardarArquivo(caminho, bytes, formato.mime);
  } catch (e) {
    console.error(e);
    return erro("Não foi possível guardar o arquivo", 502);
  }

  try {
    const documento = await prisma.$transaction(async (tx) => {
      const criado = await tx.documentoUpload.create({
        data: {
          nomeOriginal: file.name.slice(0, 255),
          nomeStorage: caminho,
          tamanho: bytes.length,
          tipo: formato.mime,
          uploadPorId: session.user.id,
          projetoId,
          clienteId,
          checklistItemId,
          tipoDocumentoId,
        },
        select: { id: true, nomeOriginal: true, tamanho: true, tipo: true, createdAt: true },
      });
      if (checklistItemId) {
        await tx.documentoChecklist.update({ where: { id: checklistItemId }, data: { enviado: true } });
      }
      await tx.historicoEvento.create({
        data: {
          tipo: "UPLOAD",
          descricao: `Documento "${criado.nomeOriginal}" enviado`,
          projetoId,
          userId: session.user.id,
          dados: JSON.stringify({ documentoId: criado.id, clienteId }),
        },
      });
      return criado;
    });
    return NextResponse.json({ documento }, { status: 201 });
  } catch (e) {
    console.error("Falha ao registrar documento:", e);
    await apagarArquivo(caminho);
    return erro("Não foi possível registrar o documento", 500);
  }
}
