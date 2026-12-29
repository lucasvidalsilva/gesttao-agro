-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'COLABORADOR',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "mfaAtivo" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "limites_uso" (
    "chave" TEXT NOT NULL,
    "contagem" INTEGER NOT NULL,
    "expiraEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "limites_uso_pkey" PRIMARY KEY ("chave")
);

-- CreateTable
CREATE TABLE "clientes" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "cpfCnpj" TEXT NOT NULL,
    "telefone" TEXT,
    "email" TEXT,
    "dataNascimento" TIMESTAMP(3),
    "dataEntrada" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "observacoes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clientes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projetos" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'INICIAL',
    "dataInicio" TIMESTAMP(3) NOT NULL,
    "dataEnvioAnalise" TIMESTAMP(3),
    "dataResposta" TIMESTAMP(3),
    "dataOcorrencia" TIMESTAMP(3),
    "observacao" TEXT,
    "valorProjeto" DOUBLE PRECISION,
    "comissao" DOUBLE PRECISION,
    "dataPagamento" TIMESTAMP(3),
    "posicao" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "clienteId" TEXT NOT NULL,
    "responsavelId" UUID NOT NULL,
    "criadorId" UUID NOT NULL,

    CONSTRAINT "projetos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documento_checklist" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "descricao" TEXT,
    "obrigatorio" BOOLEAN NOT NULL DEFAULT true,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "enviado" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "projetoId" TEXT NOT NULL,

    CONSTRAINT "documento_checklist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documento_uploads" (
    "id" TEXT NOT NULL,
    "nomeOriginal" TEXT NOT NULL,
    "nomeStorage" TEXT NOT NULL,
    "tamanho" INTEGER NOT NULL,
    "tipo" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "uploadPorId" UUID NOT NULL,
    "projetoId" TEXT,
    "clienteId" TEXT,
    "checklistItemId" TEXT,
    "tipoDocumentoId" TEXT,

    CONSTRAINT "documento_uploads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tipos_documentos" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "descricao" TEXT,
    "obrigatorio" BOOLEAN NOT NULL DEFAULT true,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tipos_documentos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transicoes_kanban" (
    "id" TEXT NOT NULL,
    "statusAnterior" TEXT NOT NULL,
    "statusNovo" TEXT NOT NULL,
    "dados" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "projetoId" TEXT NOT NULL,

    CONSTRAINT "transicoes_kanban_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "historico_eventos" (
    "id" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "descricao" TEXT NOT NULL,
    "dados" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "projetoId" TEXT,
    "userId" UUID NOT NULL,

    CONSTRAINT "historico_eventos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "clientes_cpfCnpj_key" ON "clientes"("cpfCnpj");

-- CreateIndex
CREATE INDEX "projetos_responsavelId_idx" ON "projetos"("responsavelId");

-- CreateIndex
CREATE INDEX "projetos_clienteId_idx" ON "projetos"("clienteId");

-- CreateIndex
CREATE INDEX "projetos_status_posicao_idx" ON "projetos"("status", "posicao");

-- CreateIndex
CREATE UNIQUE INDEX "documento_uploads_nomeStorage_key" ON "documento_uploads"("nomeStorage");

-- CreateIndex
CREATE UNIQUE INDEX "documento_uploads_checklistItemId_key" ON "documento_uploads"("checklistItemId");

-- CreateIndex
CREATE INDEX "documento_uploads_projetoId_idx" ON "documento_uploads"("projetoId");

-- CreateIndex
CREATE INDEX "documento_uploads_clienteId_idx" ON "documento_uploads"("clienteId");

-- CreateIndex
CREATE INDEX "historico_eventos_projetoId_createdAt_idx" ON "historico_eventos"("projetoId", "createdAt");

-- AddForeignKey
ALTER TABLE "projetos" ADD CONSTRAINT "projetos_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "clientes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projetos" ADD CONSTRAINT "projetos_criadorId_fkey" FOREIGN KEY ("criadorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projetos" ADD CONSTRAINT "projetos_responsavelId_fkey" FOREIGN KEY ("responsavelId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documento_checklist" ADD CONSTRAINT "documento_checklist_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "projetos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documento_uploads" ADD CONSTRAINT "documento_uploads_tipoDocumentoId_fkey" FOREIGN KEY ("tipoDocumentoId") REFERENCES "tipos_documentos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documento_uploads" ADD CONSTRAINT "documento_uploads_checklistItemId_fkey" FOREIGN KEY ("checklistItemId") REFERENCES "documento_checklist"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documento_uploads" ADD CONSTRAINT "documento_uploads_clienteId_fkey" FOREIGN KEY ("clienteId") REFERENCES "clientes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documento_uploads" ADD CONSTRAINT "documento_uploads_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "projetos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documento_uploads" ADD CONSTRAINT "documento_uploads_uploadPorId_fkey" FOREIGN KEY ("uploadPorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transicoes_kanban" ADD CONSTRAINT "transicoes_kanban_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "projetos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historico_eventos" ADD CONSTRAINT "historico_eventos_projetoId_fkey" FOREIGN KEY ("projetoId") REFERENCES "projetos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historico_eventos" ADD CONSTRAINT "historico_eventos_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- O Supabase publica o schema "public" em uma API. O sistema só acessa o banco
-- pelo servidor, então essa porta fica fechada: RLS ligado, sem política, e sem
-- permissão para os papéis da API, inclusive em tabelas futuras.
DO $$
DECLARE
  tabela text;
  papel text;
BEGIN
  FOR tabela IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tabela);
  END LOOP;

  FOREACH papel IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = papel) THEN
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', papel);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I', papel);
    END IF;
  END LOOP;
END $$;
