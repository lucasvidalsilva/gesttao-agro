# Gestão Agro

**Objetivo:** ajudar uma consultoria de crédito rural a acompanhar projetos, clientes e documentos, sem perder nada quando um colaborador sai.

**Estado:** retomado em 2026-12-28. Diagnóstico feito e decisões registradas. Nenhuma correção no código ainda.

**Próximo passo:** aprovar o plano abaixo e construir a fatia 1.

**Pronto quando:** o admin desativa um colaborador, distribui os projetos em aberto dele e cada novo responsável continua o trabalho, com histórico, sem que ninguém acesse o que não deve.

## Plano

1. **Base segura:** dependências atualizadas, PostgreSQL no Supabase, login, permissões por perfil e documentos em área privada, com testes de acesso.
2. **Projeto e remanejamento:** abrir o detalhe do projeto e distribuir os projetos em aberto ao desativar um colaborador.
3. **Etapas:** etapas editáveis pelo admin, encerramento com motivo e desfazer a última mudança.
4. **Uso diário:** busca, celular e painel.
5. **Visual:** nova direção, a partir da referência que Lucas vai trazer.
6. **Publicação:** Vercel e Supabase, depois da aprovação de Lucas.

## Fora da versão 1

- Atender várias consultorias no mesmo sistema.
- Acesso do produtor rural ao sistema.

## Pilha

Next.js, TypeScript, Tailwind e Prisma. O banco atual é SQLite e passa a PostgreSQL na fatia 1.
