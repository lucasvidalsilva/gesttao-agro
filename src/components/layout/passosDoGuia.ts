export interface Passo {
  /** data-guia do elemento apontado. Sem alvo, o balão fica no meio da tela. */
  alvo?: string;
  /** Fica no menu, que no celular precisa ser aberto. */
  noMenu?: boolean;
  titulo: string;
  texto: string;
}

const QUADRO = "Cada coluna é uma etapa e cada cartão é um projeto.";

/** Só entra o que a pessoa consegue usar com o perfil dela. */
export function passosDoGuia(nome: string, perfil: string): Passo[] {
  const admin = perfil === "ADMIN";
  const consulta = perfil === "VISUALIZADOR";
  const primeiroNome = nome.trim().split(/\s+/)[0];

  return [
    {
      titulo: `Boas-vindas ao Gestão Agro, ${primeiroNome}`,
      texto: "Veja em um minuto onde fica cada coisa. Você pode pular e rever quando quiser.",
    },
    {
      alvo: "quadro",
      titulo: "O quadro de projetos",
      texto: consulta
        ? `${QUADRO} Clique em um cartão para ver os detalhes. Seu perfil é de consulta, então nada muda sem querer.`
        : `${QUADRO} Clique no cartão para mudar de etapa, enviar documentos e ver detalhes. No computador, também dá para arrastar.`,
    },
    ...(consulta
      ? []
      : [
          {
            alvo: "novo-projeto",
            titulo: "Comece um projeto aqui",
            texto: "Dê um nome e escolha o cliente. Se ele ainda não existe, dá para cadastrar na mesma janela.",
          },
        ]),
    {
      alvo: "busca",
      titulo: "Ache qualquer coisa",
      texto: "Digite o nome do projeto, do cliente ou o telefone.",
    },
    {
      alvo: "avisos",
      titulo: "Avisos do dia",
      texto: "Pendências, aniversários de clientes e as últimas mudanças aparecem aqui.",
    },
    {
      alvo: "/dashboard",
      noMenu: true,
      titulo: "Painel",
      texto: admin
        ? "O que está parado, a comissão a receber e quantos projetos cada pessoa tem."
        : "O que está parado e precisa da sua atenção primeiro.",
    },
    {
      alvo: "/clientes",
      noMenu: true,
      titulo: "Clientes",
      texto: consulta
        ? "Nome e contato de todos os clientes."
        : admin
          ? "Cadastro, documentos e projetos de cada cliente."
          : "Contato de todos os clientes. Nos seus, também o cadastro completo e os documentos.",
    },
    ...(admin
      ? [
          {
            alvo: "/usuarios",
            noMenu: true,
            titulo: "Usuários",
            texto: "Crie a conta de quem entra. Quando alguém sai, você escolhe quem assume os projetos dessa pessoa.",
          },
          {
            alvo: "/configuracoes",
            noMenu: true,
            titulo: "Configurações",
            texto: "Mude as etapas do quadro e a lista de documentos que todo projeto novo pede.",
          },
          {
            alvo: "/perfil",
            noMenu: true,
            titulo: "Proteja sua conta",
            texto: "Ative o segundo fator: além da senha, o sistema pede um código do seu celular.",
          },
        ]
      : []),
    {
      alvo: "rever-guia",
      noMenu: true,
      titulo: "Tudo pronto",
      texto: "Se esquecer de algo, clique aqui para ver este guia de novo.",
    },
  ];
}
