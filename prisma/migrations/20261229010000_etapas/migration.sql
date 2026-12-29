-- Etapas do quadro passam a ser editáveis pelo admin.
CREATE TABLE "etapas" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "cor" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "ordem" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "etapas_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "etapas_nome_key" ON "etapas"("nome");
ALTER TABLE "etapas" ENABLE ROW LEVEL SECURITY;

-- Os ids repetem os status antigos, então os projetos existentes continuam na etapa certa.
INSERT INTO "etapas" ("id", "nome", "cor", "tipo", "ordem") VALUES
    ('INICIAL', 'Inicial', 'cinza', 'INICIAL', 0),
    ('EM_ANALISE', 'Em análise', 'azul', 'ANALISE', 1),
    ('COM_PENDENCIA', 'Com pendência', 'amarelo', 'PENDENCIA', 2),
    ('LIBERADO', 'Liberado', 'verde', 'LIBERACAO', 3),
    ('PAGO', 'Pago', 'esmeralda', 'PAGAMENTO', 4),
    ('ENCERRADO', 'Encerrado', 'vermelho', 'ENCERRAMENTO', 1000000);

ALTER TABLE "projetos" RENAME COLUMN "status" TO "etapaId";
ALTER INDEX "projetos_status_posicao_idx" RENAME TO "projetos_etapaId_posicao_idx";
ALTER TABLE "projetos" ADD COLUMN "motivoEncerramento" TEXT, ADD COLUMN "detalheEncerramento" TEXT;
ALTER TABLE "projetos" ADD CONSTRAINT "projetos_etapaId_fkey" FOREIGN KEY ("etapaId") REFERENCES "etapas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "transicoes_kanban" RENAME COLUMN "statusAnterior" TO "etapaAnteriorId";
ALTER TABLE "transicoes_kanban" RENAME COLUMN "statusNovo" TO "etapaNovaId";
ALTER TABLE "transicoes_kanban" ADD COLUMN "anterior" TEXT, ADD COLUMN "desfeitaEm" TIMESTAMP(3);
CREATE INDEX "transicoes_kanban_projetoId_createdAt_idx" ON "transicoes_kanban"("projetoId", "createdAt");
