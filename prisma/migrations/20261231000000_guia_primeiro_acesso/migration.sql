-- Quando a pessoa viu ou pulou o guia de primeiro acesso. Vazio: ainda não viu.
ALTER TABLE "users" ADD COLUMN "guiaVistoEm" TIMESTAMP(3);
