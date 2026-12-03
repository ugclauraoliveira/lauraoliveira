-- =========================================================================
-- ADICIONAR CONTRATOS (aba "Contratos" + link público pra marca assinar)
--
-- COMO USAR: Supabase > SQL Editor > New query > cole tudo > Run.
-- Pode rodar de novo sem medo: ele não apaga nada que já exista.
--
-- Cria duas tabelas:
-- 1) contratos_config: uma linha só, com os SEUS dados (nome, CPF/CNPJ,
--    endereço, Pix), a sua assinatura desenhada e o seu modelo de
--    cláusulas. Fica aqui no banco, e não no código do site, porque o
--    código do site é público no GitHub.
-- 2) contratos: cada contrato que você monta pra uma marca, com um "token"
--    (código aleatório) que vira o link que a marca abre pra assinar.
--
-- COMO A ASSINATURA FICA PROTEGIDA:
-- - Só você, logada, lê e edita as tabelas diretamente (RLS).
-- - A marca, sem login, só consegue duas coisas, e só no contrato do link
--   dela: LER (obter_contrato_publico) e ASSINAR (assinar_contrato).
-- - Na hora em que você assina, o texto completo do contrato é guardado e
--   ganha uma "impressão digital" (hash SHA-256). Qualquer mudança no texto
--   muda o hash, então dá pra provar que o texto assinado é aquele.
-- - Quando a marca assina, o banco registra nome, documento, e-mail, data
--   e hora, IP e navegador. Depois disso o contrato fica TRAVADO: nem você
--   consegue alterar (só apagar).
-- =========================================================================

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.contratos_config (
  id               integer primary key default 1 check (id = 1),
  nome             text not null default '',
  documento        text not null default '',   -- seu CPF ou CNPJ
  endereco         text not null default '',
  email            text not null default '',
  instagram        text not null default '',
  chave_pix        text not null default '',
  cidade           text not null default '',   -- cidade que aparece na data e no foro
  assinatura       text not null default '',   -- sua assinatura desenhada (imagem PNG)
  clausulas_padrao jsonb,                      -- seu modelo de cláusulas (null = modelo do site)
  atualizado_em    timestamptz not null default now()
);

create table if not exists public.contratos (
  id                             uuid primary key default gen_random_uuid(),
  token                          text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  status                         text not null default 'rascunho',  -- rascunho, enviado, visualizado, assinado
  proposta_id                    uuid,

  -- quem contrata (a marca)
  marca_nome                     text not null,
  marca_documento                text not null default '',
  marca_endereco                 text not null default '',
  marca_representante            text not null default '',
  marca_representante_documento  text not null default '',
  marca_email                    text not null default '',
  marca_whatsapp                 text not null default '',

  -- o combinado
  entregaveis                    text not null default '',   -- um por linha
  valor                          numeric(10,2) not null default 0,
  prazo_entrega                  text not null default '',
  ajustes                        text not null default '',
  uso_imagem                     text not null default '',
  pagamento                      text not null default '',
  foro                           text not null default '',
  clausulas                      jsonb not null default '[]'::jsonb,  -- [{"titulo":"...","texto":"..."}]

  -- a sua assinatura (cópia dos seus dados no momento em que você assinou)
  contratada                     jsonb,
  contratada_assinatura          text,
  contratada_assinou_em          timestamptz,
  texto_final                    text,     -- o texto completo que foi assinado
  hash_documento                 text,     -- SHA-256 do texto_final (o banco calcula sozinho)

  -- a assinatura da marca
  visualizado_em                 timestamptz,
  assinado_em                    timestamptz,
  assinante_nome                 text,
  assinante_documento            text,
  assinante_email                text,
  assinante_ip                   text,
  assinante_navegador            text,
  assinatura_marca               text,

  criado_em                      timestamptz not null default now(),
  atualizado_em                  timestamptz not null default now()
);

-- ---------- RLS: só você, logada, mexe direto nas tabelas ----------

alter table public.contratos_config enable row level security;
drop policy if exists "laura le config contratos" on public.contratos_config;
drop policy if exists "laura cadastra config contratos" on public.contratos_config;
drop policy if exists "laura edita config contratos" on public.contratos_config;
create policy "laura le config contratos" on public.contratos_config
  for select to authenticated using (true);
create policy "laura cadastra config contratos" on public.contratos_config
  for insert to authenticated with check (true);
create policy "laura edita config contratos" on public.contratos_config
  for update to authenticated using (true) with check (true);

alter table public.contratos enable row level security;
drop policy if exists "laura le contratos" on public.contratos;
drop policy if exists "laura cadastra contratos" on public.contratos;
drop policy if exists "laura edita contratos" on public.contratos;
drop policy if exists "laura apaga contratos" on public.contratos;
create policy "laura le contratos" on public.contratos
  for select to authenticated using (true);
create policy "laura cadastra contratos" on public.contratos
  for insert to authenticated with check (true);
create policy "laura edita contratos" on public.contratos
  for update to authenticated using (true) with check (true);
create policy "laura apaga contratos" on public.contratos
  for delete to authenticated using (true);

-- ---------- Travas automáticas ----------
-- 1) Calcula o hash sempre que o texto final muda.
-- 2) Depois que a marca assina, ninguém altera mais o contrato.
-- 3) Depois que você assina, o texto não muda sem você tirar a sua
--    assinatura antes (o painel faz isso pelo botão "Editar contrato").

create or replace function public.contratos_travas()
returns trigger
language plpgsql
set search_path = public, extensions
as $$
begin
  if tg_op = 'UPDATE' then
    if old.assinado_em is not null then
      raise exception 'Este contrato já foi assinado pela marca e não pode mais ser alterado.';
    end if;
    if old.contratada_assinou_em is not null
       and new.contratada_assinou_em is not null
       and new.texto_final is distinct from old.texto_final then
      raise exception 'Você já assinou este contrato. Para mudar o texto, use "Editar contrato" (isso tira a sua assinatura).';
    end if;
  end if;

  if new.texto_final is null or new.texto_final = '' then
    new.hash_documento := null;
  else
    new.hash_documento := encode(digest(convert_to(new.texto_final, 'UTF8'), 'sha256'), 'hex');
  end if;

  new.atualizado_em := now();
  return new;
end;
$$;

drop trigger if exists contratos_travas on public.contratos;
create trigger contratos_travas
  before insert or update on public.contratos
  for each row execute function public.contratos_travas();

-- ---------- Funções públicas (as "portinhas" da marca) ----------

-- A marca abre o link: devolve só aquele contrato, e só depois que você
-- assinou. Marca como "visualizado" na primeira vez.
create or replace function public.obter_contrato_publico(token_busca text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  c public.contratos;
begin
  select * into c from public.contratos
   where token = token_busca and contratada_assinou_em is not null
   limit 1;

  if not found then
    return null;
  end if;

  if c.assinado_em is null and c.visualizado_em is null then
    update public.contratos
       set visualizado_em = now(), status = 'visualizado'
     where id = c.id
     returning * into c;
  end if;

  return to_jsonb(c) - 'proposta_id';
end;
$$;

-- A marca assina: confere tudo, registra as provas e trava o contrato.
create or replace function public.assinar_contrato(
  token_busca     text,
  nome            text,
  documento       text,
  email           text,
  assinatura      text,
  navegador       text,
  hash_conferido  text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  c public.contratos;
  cabecalhos json;
  ip text;
  doc_digitos text := regexp_replace(coalesce(documento, ''), '\D', '', 'g');
begin
  select * into c from public.contratos
   where token = token_busca and contratada_assinou_em is not null
   for update;

  if not found then
    raise exception 'Contrato não encontrado.';
  end if;
  if c.assinado_em is not null then
    raise exception 'Este contrato já foi assinado.';
  end if;
  if hash_conferido is distinct from c.hash_documento then
    raise exception 'O contrato mudou desde que você abriu a página. Recarregue e leia de novo antes de assinar.';
  end if;
  if length(trim(coalesce(nome, ''))) < 5 then
    raise exception 'Preencha o nome completo.';
  end if;
  if length(doc_digitos) not in (11, 14) then
    raise exception 'Preencha um CPF ou CNPJ válido.';
  end if;
  if coalesce(email, '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Preencha um e-mail válido.';
  end if;
  if coalesce(assinatura, '') not like 'data:image/png;base64,%' or length(assinatura) > 500000 then
    raise exception 'Desenhe a assinatura antes de assinar.';
  end if;

  begin
    cabecalhos := nullif(current_setting('request.headers', true), '')::json;
  exception when others then
    cabecalhos := null;
  end;
  ip := trim(split_part(coalesce(cabecalhos ->> 'x-forwarded-for', cabecalhos ->> 'x-real-ip', ''), ',', 1));

  update public.contratos set
    assinante_nome      = trim(nome),
    assinante_documento = doc_digitos,
    assinante_email     = lower(trim(email)),
    assinante_ip        = nullif(ip, ''),
    assinante_navegador = left(coalesce(navegador, ''), 300),
    assinatura_marca    = assinatura,
    assinado_em         = now(),
    status              = 'assinado'
  where id = c.id
  returning * into c;

  return to_jsonb(c) - 'proposta_id';
end;
$$;

revoke all on function public.obter_contrato_publico(text) from public;
revoke all on function public.assinar_contrato(text, text, text, text, text, text, text) from public;
grant execute on function public.obter_contrato_publico(text) to anon, authenticated;
grant execute on function public.assinar_contrato(text, text, text, text, text, text, text) to anon, authenticated;

-- Avisa o Supabase que tem tabela nova (sem isso, às vezes o painel demora pra enxergar).
notify pgrst, 'reload schema';
