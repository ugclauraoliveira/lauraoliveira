-- =========================================================================
-- RENOMEAR "POSTAR" PARA "ENVIADO" NO CALENDÁRIO
--
-- COMO USAR: Supabase > SQL Editor > New query > cole tudo > Run.
--
-- Atualiza os itens do calendário que estavam marcados como "postar"
-- pra ficarem "enviado" (é só o nome que mudou, a função é a mesma).
--
-- Pode rodar esse arquivo mais de uma vez sem medo: na segunda vez,
-- simplesmente não encontra mais nenhum item "postar" pra mudar.
-- =========================================================================

update public.calendario set tipo = 'enviado' where tipo = 'postar';
