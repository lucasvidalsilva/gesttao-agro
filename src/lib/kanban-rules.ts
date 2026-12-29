export interface ChecklistDocumentoPadrao {
  nome: string;
  descricao: string;
  obrigatorio: boolean;
}

/**
 * Lista padrão de documentos para o checklist de um projeto.
 * Esses itens são criados automaticamente ao iniciar um novo projeto.
 */
export const CHECKLIST_DOCUMENTOS_PADRAO: ChecklistDocumentoPadrao[] = [
  {
    nome: "DARF",
    descricao: "Documento de Arrecadação de Receitas Federais",
    obrigatorio: true,
  },
  {
    nome: "Documento Pessoal (RG/CPF)",
    descricao: "Cópia do RG ou CPF do proprietário",
    obrigatorio: true,
  },
  {
    nome: "Comprovante de Endereço",
    descricao: "Comprovante de endereço atualizado (últimos 3 meses)",
    obrigatorio: true,
  },
  {
    nome: "Contrato Social / Matrícula do Imóvel",
    descricao: "Contrato social da empresa ou matrícula atualizada do imóvel rural",
    obrigatorio: true,
  },
  {
    nome: "Declaração do ITR",
    descricao: "Última declaração do Imposto sobre a Propriedade Territorial Rural",
    obrigatorio: true,
  },
  {
    nome: "Certidão Negativa de Débitos",
    descricao: "Certidão negativa de débitos federais, estaduais ou municipais",
    obrigatorio: false,
  },
  {
    nome: "Outros Documentos",
    descricao: "Documentos adicionais relevantes ao projeto",
    obrigatorio: false,
  },
];
