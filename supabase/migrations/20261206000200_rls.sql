-- RLS: tudo filtrado pelas empresas do usuário logado (membros de auth.uid()).
-- anon não acessa NENHUMA tabela: a proposta pública passa por rota no servidor.

alter table public.empresas enable row level security;
alter table public.membros enable row level security;
alter table public.fitas enable row level security;
alter table public.chapas enable row level security;
alter table public.ferragens enable row level security;
alter table public.servicos enable row level security;
alter table public.clientes enable row level security;
alter table public.orcamentos enable row level security;
alter table public.orcamento_ambientes enable row level security;
alter table public.orcamento_itens enable row level security;
alter table public.orcamento_pecas_livres enable row level security;

revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon, public;
grant execute on function public.minhas_empresas() to authenticated;
grant execute on function public.criar_empresa(text) to authenticated;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke execute on functions from anon, public;

-- Empresa: o membro lê e edita; criação só via criar_empresa(); sem exclusão.
create policy empresas_ler on public.empresas for select to authenticated
  using (id in (select public.minhas_empresas()));
create policy empresas_editar on public.empresas for update to authenticated
  using (id in (select public.minhas_empresas()))
  with check (id in (select public.minhas_empresas()));

-- Membros: cada um vê as próprias linhas; alterações só via funções.
create policy membros_ler on public.membros for select to authenticated
  using (user_id = (select auth.uid()));

-- Cadastros e orçamentos: ler, criar e editar (inativar). Sem DELETE:
-- o que já foi usado nunca some; orçamento vira recusado/expirado.
do $$
declare t text;
begin
  foreach t in array array['fitas', 'chapas', 'ferragens', 'servicos', 'clientes', 'orcamentos'] loop
    execute format($f$
      create policy %1$s_ler on public.%1$I for select to authenticated
        using (empresa_id in (select public.minhas_empresas()));
      create policy %1$s_criar on public.%1$I for insert to authenticated
        with check (empresa_id in (select public.minhas_empresas()));
      create policy %1$s_editar on public.%1$I for update to authenticated
        using (empresa_id in (select public.minhas_empresas()))
        with check (empresa_id in (select public.minhas_empresas()));
    $f$, t);
  end loop;

  -- Partes do orçamento: CRUD completo (o congelamento é feito pelos triggers).
  foreach t in array array['orcamento_ambientes', 'orcamento_itens', 'orcamento_pecas_livres'] loop
    execute format($f$
      create policy %1$s_tudo on public.%1$I for all to authenticated
        using (empresa_id in (select public.minhas_empresas()))
        with check (empresa_id in (select public.minhas_empresas()));
    $f$, t);
  end loop;
end $$;
