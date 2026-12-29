import type { Prisma } from "@prisma/client";

export type UsuarioSessao = { id: string; name: string; email: string; role: string };

/**
 * Regra de acesso (decisoes.md, 2026-12-28):
 * - nome e contato dos clientes: todos;
 * - CPF/CNPJ, projetos e documentos: responsável pelo projeto e admin.
 */
export function ehAdmin(usuario: UsuarioSessao): boolean {
  return usuario.role === "ADMIN";
}

export function podeEscrever(usuario: UsuarioSessao): boolean {
  return usuario.role === "ADMIN" || usuario.role === "COLABORADOR";
}

export function projetosVisiveis(usuario: UsuarioSessao): Prisma.ProjetoWhereInput {
  return ehAdmin(usuario) ? {} : { responsavelId: usuario.id };
}

/** Clientes cujos dados completos o usuário pode ver. */
export function clientesCompletos(usuario: UsuarioSessao): Prisma.ClienteWhereInput {
  return ehAdmin(usuario) ? {} : { projetos: { some: { responsavelId: usuario.id } } };
}

export function documentosVisiveis(usuario: UsuarioSessao): Prisma.DocumentoUploadWhereInput {
  if (ehAdmin(usuario)) return {};
  return {
    OR: [
      { projeto: { is: projetosVisiveis(usuario) } },
      { cliente: { is: clientesCompletos(usuario) } },
    ],
  };
}
