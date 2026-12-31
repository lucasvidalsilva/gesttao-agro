-- O checklist do projeto passa a sair da lista de documentos em Configurações.
ALTER TABLE "documento_checklist" ADD COLUMN "tipoDocumentoId" TEXT;
ALTER TABLE "documento_checklist" ADD CONSTRAINT "documento_checklist_tipoDocumentoId_fkey" FOREIGN KEY ("tipoDocumentoId") REFERENCES "tipos_documentos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A lista que estava fixa no código. createdAt define a ordem na tela.
INSERT INTO "tipos_documentos" ("id", "nome", "descricao", "obrigatorio", "createdAt", "updatedAt")
SELECT v.id, v.nome, v.descricao, v.obrigatorio, CURRENT_TIMESTAMP + v.n * INTERVAL '1 millisecond', CURRENT_TIMESTAMP
FROM (VALUES
    (1, 'DARF', 'DARF', 'Documento de Arrecadação de Receitas Federais', true),
    (2, 'DOCUMENTO_PESSOAL', 'Documento Pessoal (RG/CPF)', 'Cópia do RG ou CPF do proprietário', true),
    (3, 'COMPROVANTE_ENDERECO', 'Comprovante de Endereço', 'Comprovante de endereço atualizado (últimos 3 meses)', true),
    (4, 'CONTRATO_OU_MATRICULA', 'Contrato Social / Matrícula do Imóvel', 'Contrato social da empresa ou matrícula atualizada do imóvel rural', true),
    (5, 'ITR', 'Declaração do ITR', 'Última declaração do Imposto sobre a Propriedade Territorial Rural', true),
    (6, 'CND', 'Certidão Negativa de Débitos', 'Certidão negativa de débitos federais, estaduais ou municipais', false),
    (7, 'OUTROS', 'Outros Documentos', 'Documentos adicionais relevantes ao projeto', false)
) AS v(n, id, nome, descricao, obrigatorio)
WHERE NOT EXISTS (SELECT 1 FROM "tipos_documentos" t WHERE lower(t."nome") = lower(v.nome));
