-- Prova que a empresa A não lê nem altera nada da empresa B (e regras de banco).
-- Roda com: npx supabase test db   (precisa do Docker; roda no CI)
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- ---------- Dados (como postgres, sem RLS) ----------
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@teste.local'),
  ('22222222-2222-2222-2222-222222222222', 'b@teste.local'),
  ('33333333-3333-3333-3333-333333333333', 'novo@teste.local');

insert into public.empresas (id, nome) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Marcenaria A'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Marcenaria B');
insert into public.membros (empresa_id, user_id) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222');

insert into public.chapas (id, empresa_id, nome, espessura_mm, custo_chapa_centavos) values
  ('a1a1a1a1-0000-0000-0000-000000000000', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'MDF A', 15, 25000),
  ('b1b1b1b1-0000-0000-0000-000000000000', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'MDF B', 15, 26000);
insert into public.clientes (id, empresa_id, nome) values
  ('b2b2b2b2-0000-0000-0000-000000000000', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Cliente de B');
insert into public.orcamentos (id, empresa_id, titulo) values
  ('a3a3a3a3-0000-0000-0000-000000000000', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Cozinha A'),
  ('b3b3b3b3-0000-0000-0000-000000000000', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Cozinha B');

-- ---------- Como usuário A ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select is((select count(*)::int from public.empresas), 1, 'A vê só a própria empresa');
select is((select count(*)::int from public.chapas), 1, 'A vê só as próprias chapas');
select is((select count(*)::int from public.clientes), 0, 'A não vê clientes de B');
select is((select count(*)::int from public.orcamentos where id = 'b3b3b3b3-0000-0000-0000-000000000000'), 0, 'A não lê orçamento de B');
select is((select count(*)::int from public.membros), 1, 'A vê só a própria linha de membro');

update public.chapas set custo_chapa_centavos = 1 where id = 'b1b1b1b1-0000-0000-0000-000000000000';
update public.empresas set nome = 'invadida' where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
delete from public.chapas where id = 'a1a1a1a1-0000-0000-0000-000000000000';

select throws_ok(
  $$insert into public.chapas (empresa_id, nome, espessura_mm, custo_chapa_centavos)
    values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'intrusa', 15, 1)$$,
  '42501', null, 'A não cria chapa na empresa B');
select throws_ok(
  $$update public.chapas set empresa_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' where id = 'a1a1a1a1-0000-0000-0000-000000000000'$$,
  '42501', null, 'A não move a própria chapa para B');
select throws_ok(
  $$insert into public.orcamento_ambientes (empresa_id, orcamento_id, nome)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'b3b3b3b3-0000-0000-0000-000000000000', 'Sala')$$,
  '23503', null, 'A não pendura ambiente no orçamento de B');
select throws_ok(
  $$insert into public.orcamentos (empresa_id, titulo, cliente_id)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'X', 'b2b2b2b2-0000-0000-0000-000000000000')$$,
  '23503', null, 'A não usa cliente de B no próprio orçamento');
select throws_ok($$select public.criar_empresa('Segunda')$$, '23505', null, 'usuário com marcenaria não cria outra');

-- número sequencial por empresa
insert into public.orcamentos (empresa_id, titulo) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Banheiro A');
select is(
  (select array_agg(numero order by numero) from public.orcamentos),
  array[1, 2], 'orçamentos de A numerados 1 e 2');
select is(
  (select length(token_publico) from public.orcamentos where id = 'a3a3a3a3-0000-0000-0000-000000000000'),
  64, 'token público tem 32 bytes (64 hex)');

-- ---------- Como B ----------
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
select is((select array_agg(numero) from public.orcamentos), array[1], 'B tem a própria numeração');
select is((select count(*)::int from public.chapas where id = 'a1a1a1a1-0000-0000-0000-000000000000'), 0, 'B não vê chapa de A');

-- ---------- Usuário novo: onboarding ----------
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
select isnt(public.criar_empresa('Marcenaria Nova'), null, 'usuário novo cria a marcenaria');
select is((select nome from public.empresas), 'Marcenaria Nova', 'e passa a enxergar só ela');

-- ---------- anon ----------
reset role;
set local role anon;
select throws_ok($$select * from public.orcamentos$$, '42501', null, 'anon não lê orçamentos');
select throws_ok($$select * from public.chapas$$, '42501', null, 'anon não lê chapas');
select throws_ok($$select public.criar_empresa('anon')$$, '42501', null, 'anon não cria empresa');

-- ---------- Conferência como postgres ----------
reset role;
select is((select custo_chapa_centavos from public.chapas where id = 'b1b1b1b1-0000-0000-0000-000000000000'), 26000, 'UPDATE de A na chapa de B não teve efeito');
select is((select nome from public.empresas where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'), 'Marcenaria B', 'UPDATE de A na empresa de B não teve efeito');
select is((select count(*)::int from public.chapas where id = 'a1a1a1a1-0000-0000-0000-000000000000'), 1, 'cadastro não pode ser apagado (inativar)');

-- ---------- Orçamento aprovado fica congelado ----------
update public.orcamentos set status = 'aprovado' where id = 'a3a3a3a3-0000-0000-0000-000000000000';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select throws_ok(
  $$update public.orcamentos set titulo = 'mudou' where id = 'a3a3a3a3-0000-0000-0000-000000000000'$$,
  'P0001', null, 'aprovado não muda');
select throws_ok(
  $$insert into public.orcamento_ambientes (empresa_id, orcamento_id, nome)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a3a3a3a3-0000-0000-0000-000000000000', 'Sala')$$,
  'P0001', null, 'aprovado não ganha ambiente novo');

select * from finish();
rollback;
