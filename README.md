# Gestão Agro

**Objetivo:** ajudar uma consultoria de crédito rural a acompanhar projetos, clientes e documentos, sem perder nada quando um colaborador sai.

**Estado:** fatias 1 (base segura), 2 (projeto e remanejamento), 3 (etapas), 4 (uso diário) e 5 (visual) prontas em 2026-12-29, na branch `feat/retomada-gestao-agro`. Testada só na máquina, com um emulador do Supabase.

**Próximo passo:** Lucas está testando na máquina, com o sistema vazio. Corrigir o que incomodar. A primeira rodada (avisos, documentos, esperas e guia) entrou em 2026-12-31. Depois, fatia 6, publicação, só com a aprovação dele.

**Pronto quando:** o admin desativa um colaborador, distribui os projetos em aberto dele e cada novo responsável continua o trabalho, com histórico, sem que ninguém acesse o que não deve.

## Plano

1. **Base segura (feita):** dependências atualizadas, PostgreSQL no Supabase, login, permissões por perfil e documentos em área privada, com testes de acesso.
2. **Projeto e remanejamento (feita):** abrir o detalhe do projeto e distribuir os projetos em aberto ao desativar um colaborador.
3. **Etapas (feita):** etapas editáveis pelo admin, encerramento com motivo e desfazer a última mudança.
4. **Uso diário (feita):** busca, telas no celular e painel com o que precisa de atenção.
5. **Visual (feita):** nova direção em todas as telas, com tema claro e escuro.
6. **Publicação:** Vercel e Supabase, depois da aprovação de Lucas.

## Fora da versão 1

- Atender várias consultorias no mesmo sistema.
- Acesso do produtor rural ao sistema.

## Rodar na máquina

Precisa de Node 24. Não precisa de Docker nem de conta em serviço nenhum.

```
npm install
npm run local
```

Sobe PostgreSQL e emulador do Supabase em `.local/`, com uma conta de administrador e o resto vazio. As contas aparecem no terminal. Ao reiniciar, todas voltam a usar a senha de `.local/senha.txt`. Documentos enviados e segundo fator somem ao reiniciar, porque o emulador guarda isso na memória.

| Comando | Para quê |
| --- | --- |
| `npm test` | Permissões, documentos, sessão, saída de colaborador, etapas, checklist, busca e painel, em um PostgreSQL descartável |
| `npm run test:navegador` | Abre o Edge e percorre as telas: entrada, projeto novo, envio de documentos, mudança de etapa, erros, perfis, celular e guia. Compila antes |
| `npm run build` | Confere os tipos e gera a versão final |
| `npm run lint` | Ainda acusa 4 erros antigos |

## Onde fica cada regra

- `src/lib/permissoes.ts`: quem vê o quê. Toda leitura e escrita passa por aqui.
- `src/auth.ts`: sessão, conta ativa e segundo fator, conferidos no banco a cada requisição.
- `src/features/usuarios/actions.ts`: saída de colaborador, em uma transação só.
- `src/lib/etapas.ts`: tipos de etapa, o que cada um significa e quando um projeto pode mudar.
- `src/features/configuracoes/actions.ts`: lista de documentos que vira o checklist de cada projeto novo.
- `src/features/busca/actions.ts` e `src/lib/texto.ts`: o que a busca acha para cada pessoa.
- `src/features/historico/consultas.ts`: números e listas do painel.
- `src/app/globals.css` e `src/lib/tema.ts`: cores do claro e do escuro. Tela nova usa esses nomes, sem cor fixa.
- `src/components/ui/Avisos.tsx` e `Janela.tsx`: todo erro, confirmação e janela sai daqui. Não usar aviso de canto para erro.
- `src/components/layout/passosDoGuia.ts`: texto do guia de primeiro acesso, por perfil.
- `src/lib/arquivos.ts`: tipos e tamanho de documento.

## Antes de publicar

- [ ] Imagem da lavoura, feita por IA do Google: conferir os termos de uso ou trocar por foto própria.
- [ ] Repositório privado. Nunca reaproveitar a chave e a senha antigas, que estão no histórico.
- [ ] Projeto no Supabase com cadastro público desligado, segundo fator TOTP ligado e bucket privado `documentos`.
- [ ] Preencher as variáveis de `.env.example` e rodar `npm run banco:migrar` e `npm run admin:criar`.
- [ ] Repetir entrada, segundo fator, envio e download no Supabase real. O emulador não prova o serviço.

## Pilha

Next.js 16, TypeScript, Tailwind, Prisma 7, PostgreSQL e Supabase (login e arquivos).
