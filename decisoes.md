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

## Em aberto

- **Visual:** Lucas vai trazer a referência. Até lá, só segurança e fluxo.
