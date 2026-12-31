# Decisões

## 2026-12-28: público do sistema

- **Escolha:** consultoria de crédito rural. O produtor é o cliente dela.
- **Por quê:** é o fluxo que já existe no código.
- **Descartado:** sistema para o produtor na própria fazenda e produto para várias empresas.

## 2026-12-28: saída de colaborador

- **Escolha:** ao desativar, o admin passa os projetos em aberto para uma pessoa ou divide entre várias. A conta só é desativada quando nenhum projeto em aberto ficar sem responsável. Tudo entra no histórico.
- **Por quê:** é o objetivo principal do sistema.
- **Descartado:** substituto único obrigatório e fila sem responsável.

## 2026-12-28: o que o colaborador vê

- **Escolha:** nome e contato dos clientes para todos. CPF ou CNPJ completo, projetos e documentos só para o responsável e o admin.
- **Por quê:** escolha de Lucas.
- **Descartado:** ver só a própria carteira e ver tudo.

## 2026-12-28: etapas

- **Escolha:** etapas editáveis pelo admin. O padrão já vem pronto: Inicial, Em análise, Com pendência, Liberado, Pago e Encerrado, este com motivo (negado, desistência ou outro). O admin pode desfazer a última mudança.
- **Por quê:** o padrão facilita o começo e a edição atende quem trabalha diferente.
- **Descartado:** etapas fixas no código.

## 2026-12-28: hospedagem

- **Escolha:** Vercel e Supabase. Ainda sem contratação.
- **Por quê:** um caminho só, acessível de qualquer lugar. Hoje o código se divide entre local e nuvem.
- **Descartado:** Cloudflare e computador do escritório.

## 2026-12-28: dados

- **Escolha:** começar do zero, sem migração, e testar só com dados fictícios.
- **Por quê:** ninguém usa o sistema ainda.

## 2026-12-28: login e acesso

- **Escolha:** login do Supabase, com perfil, conta ativa e exigência de segundo fator lidos do nosso banco a cada requisição. O navegador não fala com o Supabase.
- **Por quê:** desativar alguém precisa cortar o acesso na hora.
- **Descartado:** login próprio com Auth.js, que guardava o perfil no token por 24 horas.

## 2026-12-28: documentos

- **Escolha:** bucket privado, download por rota que confere a permissão, conteúdo conferido no envio e limite de 4 MB.
- **Por quê:** a Vercel recusa requisição acima de 4,5 MB.
- **Descartado, por enquanto:** envio direto ao Supabase, que aceita arquivo maior e dá mais trabalho.

## 2026-12-28: ambiente local

- **Escolha:** PostgreSQL embutido e emulador próprio do Supabase.
- **Por quê:** o Supabase local exige Docker no Windows.
- **Limite:** não substitui o teste em um projeto Supabase real.

## 2026-12-28: como a carteira é distribuída

- **Escolha:** passar os projetos e desativar a conta acontecem juntos, tudo ou nada. Se a carteira mudar com a tela aberta, o sistema recusa e pede para conferir.
- **Por quê:** nenhum projeto em aberto pode ficar com quem saiu.
- **Projeto pago:** continua no nome de quem saiu, visível para o admin.
- **Quem recebe:** admin ou colaborador com conta ativa. Visualizador não recebe.
- **Reativar:** devolve o acesso, mas não os projetos.

## 2026-12-28: como as etapas funcionam

- **Escolha:** o admin muda nome, cor, ordem e o que a etapa pede (nada, data de análise, pendência, valores ou pagamento). As regras seguem esse tipo, nunca o nome.
- **Etapas fixas:** a primeira e a de encerramento sempre existem. Só nome e cor mudam.
- **Movimento:** livre entre as etapas do meio, porque a ordem agora é do admin. Sair do começo exige os documentos obrigatórios do cliente, menos para encerrar. Pagar sem ter passado pela liberação exige os valores.
- **Etapa final (pagamento e encerramento):** não tem saída. Só o admin reabre, desfazendo.
- **Excluir:** só etapa vazia.
- **Desfazer:** só o admin, um passo por vez, com os valores que o projeto tinha. Se o responsável já saiu, o admin escolhe quem assume. Se a etapa anterior foi excluída, volta para a primeira.
- **Descartado:** tabela de caminhos permitidos entre etapas, que o admin teria de manter a cada etapa nova.

## 2026-12-29: uso diário

- **Busca:** acha projetos por nome ou cliente, e clientes por nome, telefone ou e-mail, sem ligar para acento. CPF ou CNPJ só acha cliente que a pessoa já pode ver completo, porque um resultado confirmaria o número.
- **Painel:** aberto a todos. Cada um vê a própria carteira, e o admin vê todas e a divisão da equipe. Mostra pendências e projetos há mais tempo na mesma etapa.
- **Sem prazo de alerta:** a lista ordena por dias parados. Um limite, como 15 dias, depende de a consultoria dizer o que é atraso.
- **Comissão a receber:** soma dos projetos em aberto com comissão informada. **Paga no mês:** projetos na etapa de pagamento, pela data do pagamento.
- **Celular:** o quadro mostra uma etapa por vez. Para mudar de etapa, usar "Mover para..." no projeto aberto.
- **Fuso:** Cuiabá, o mesmo do computador de Lucas. Fica em `src/utils/format.ts` e precisa ser confirmado com a consultoria.
- **Descartado:** painel só para o admin e tabela de projetos recentes, que não dizia o que fazer.

## 2026-12-31: experiência de uso

Pedido de Lucas ao testar: erro tem de dizer o que fazer, documento que falta deve abrir o envio, a espera precisa aparecer e o primeiro acesso precisa de guia.

- **Documento que falta abre o envio:** mudar de etapa sem os obrigatórios leva à lista do que falta. Com tudo enviado, segue para a etapa escolhida. O cartão mostra quantos faltam.
- **O enviado ali vai para o cadastro do cliente,** então vale para os outros projetos dele.
- **Aviso de canto só para o que deu certo.** Erro de formulário aparece no formulário, com o que foi digitado preservado. Os outros abrem uma janela com o motivo e, quando existe, o botão que resolve.
- **Guia só na primeira vez, por conta e por perfil:** 11 passos para o administrador, 8 para o colaborador e 7 para o visualizador. Guardado no banco, para não repetir em outro computador. "Como usar", no menu, mostra de novo.
- **Cliente novo sem sair do projeto novo.**
- **Visualizador não vê botão que não pode usar.**
- **Testes no navegador com Playwright,** da Microsoft, usando o Edge do Windows. Só entra no desenvolvimento.

## 2026-12-30: checklist em Configurações

Pedido de Lucas ao testar: o checklist do projeto não aparecia em Configurações.

- **Uma lista só:** os sete documentos que estavam fixos no código foram para Configurações, onde o admin adiciona, edita, desativa e exclui. Descartado manter duas listas (do cliente e do projeto), porque o mesmo DARF teria de ser enviado duas vezes.
- **Vale para projeto novo:** cada projeto guarda a lista do dia em que nasceu.
- **Obrigatório segura o projeto na etapa inicial.** Conta o que foi enviado pelo checklist do projeto ou pelo cadastro do cliente. O enviado pelo projeto vale só para ele.
- **Os sete documentos só entram em lista vazia.** Lucas montou a própria lista antes de a atualização chegar ao banco dele, e misturar as duas criaria itens repetidos (2026-12-31).
- **Sistema local começa vazio:** só o administrador. Saíram os produtores e colaboradores de exemplo.

## 2026-12-29: visual aprovado e aplicado

Lucas aprovou a proposta do painel (`entregas/2026-12-visual/`) e pediu para levar a todas as telas.

- **Das referências:** barra lateral verde-escura, limão como único destaque, barras grossas e cartão escuro vieram do painel "Harvest". A cena larga com título e números por cima veio do "Intelligent Eco System". Clima, mapa e ilustração ficaram de fora.
- **Limão só para agir ou chamar atenção:** botão principal, pendência, aviso e página aberta.
- **Cores das etapas:** continuam no quadro. No gráfico do painel, só a pendência ganha cor, para o limão não perder o sentido.
- **Claro e escuro:** cada pessoa escolhe no menu. A escolha fica no navegador, então vale por computador. Começa no claro. Descartado guardar na conta, que pediria mudança no banco.
- **Marca:** folha cortada por sulcos de plantio, com a letra Figtree.
- **Tela de entrada:** saíram as frases de propaganda e a menção a uma política de privacidade que não existe.
- **Imagem da lavoura:** o certificado dentro de `public/login_bg.png` diz que ela foi criada por IA do Google. Não é foto real. Conferir os termos da ferramenta usada ou trocar por foto própria antes de publicar.

## 2026-12-29: base do visual

- **Uso principal:** computador do escritório. O celular continua funcionando, sem ser o foco.
- **Fundo:** claro e escuro, com troca por pessoa.
- **Marca:** a consultoria não tem logo nem cor a seguir. Fica o nome Gestão Agro, com letra, cor e sinal próprios.

## Em aberto

- **CPF por meio de projeto novo:** qualquer colaborador pode criar um projeto para qualquer cliente e, com isso, passar a ver o CPF e os documentos dele. A criação fica no histórico. Falta Lucas dizer se isso basta ou se o admin deve aprovar.
- **Documento acima de 4 MB:** confirmar com a consultoria se é comum.
- **Perfil Visualizador:** hoje só vê nome e contato dos clientes. Definir se ainda serve.
- **Trocar o responsável sem ninguém sair (férias, excesso de trabalho):** ainda não existe. Definir se entra na versão 1.
