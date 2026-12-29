import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { documentosVisiveis } from "@/lib/permissoes";
import { lerArquivo } from "@/lib/storage";

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Informe o documento" }, { status: 400 });

  const documento = await prisma.documentoUpload.findFirst({
    where: { AND: [{ id }, documentosVisiveis(session.user)] },
  });
  const arquivo = documento && (await lerArquivo(documento.nomeStorage));
  if (!documento || !arquivo) {
    return NextResponse.json({ error: "Documento não encontrado" }, { status: 404 });
  }

  await prisma.historicoEvento.create({
    data: {
      tipo: "DOWNLOAD",
      descricao: `Download do documento "${documento.nomeOriginal}"`,
      projetoId: documento.projetoId,
      userId: session.user.id,
      dados: JSON.stringify({ documentoId: documento.id }),
    },
  });

  return new NextResponse(arquivo, {
    headers: {
      "Content-Type": documento.tipo,
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(documento.nomeOriginal)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
