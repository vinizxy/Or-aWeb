-- OrçaWeb: schema inicial (multi-tenant por empresa_id)
-- Dinheiro em centavos, medidas em mm, percentuais em pontos-base (10000 = 100%), tempo em minutos.

-- ============================================================
-- Utilidades
-- ============================================================

create or replace function public.tocar_atualizado_em()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.atualizado_em := now();
  return new;
end $$;

-- ============================================================
-- Empresas e membros
-- ============================================================

create table public.empresas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 1 and 120),
  logo_url text,
  cor_primaria text not null default '#1F4D3A' check (cor_primaria ~ '^#[0-9A-Fa-f]{6}$'),
  whatsapp text check (whatsapp ~ '^[0-9]{10,13}$'),
  cidade text,
  cnpj_cpf text,
  endereco text,

  -- percentuais sobre o PREÇO DE VENDA (divisor)
  imposto_bp int not null default 600 check (imposto_bp between 0 and 10000),
  comissao_bp int not null default 0 check (comissao_bp between 0 and 10000),
  despesas_fixas_bp int not null default 1500 check (despesas_fixas_bp between 0 and 10000),
  lucro_alvo_bp int not null default 2000 check (lucro_alvo_bp between 0 and 10000),
  lucro_minimo_bp int not null default 1000 check (lucro_minimo_bp between 0 and 10000),
  constraint percentuais_abaixo_de_100 check (imposto_bp + comissao_bp + despesas_fixas_bp + lucro_alvo_bp < 10000),
  constraint minimo_ate_alvo check (lucro_minimo_bp <= lucro_alvo_bp),

  -- custos
  custo_hora_producao_centavos int not null default 4000 check (custo_hora_producao_centavos >= 0),
  custo_hora_instalacao_centavos int not null default 5000 check (custo_hora_instalacao_centavos >= 0),
  insumos_bp int not null default 500 check (insumos_bp between 0 and 10000),

  -- chapas e fita
  aproveitamento_bp int not null default 8000 check (aproveitamento_bp between 1 and 10000),
  modo_cobranca_chapa text not null default 'chapa_inteira' check (modo_cobranca_chapa in ('chapa_inteira', 'area_com_perda')),
  perda_fita_bp int not null default 1000 check (perda_fita_bp between 0 and 10000),

  -- minutos sugeridos de produção
  minutos_base_modulo int not null default 120 check (minutos_base_modulo >= 0),
  minutos_por_porta int not null default 30 check (minutos_por_porta >= 0),
  minutos_por_gaveta int not null default 60 check (minutos_por_gaveta >= 0),

  -- proposta
  validade_dias int not null default 7 check (validade_dias between 1 and 90),
  entrada_bp int not null default 5000 check (entrada_bp between 0 and 10000),
  prazo_producao_dias_uteis int not null default 20 check (prazo_producao_dias_uteis between 1 and 365),
  garantia_texto text not null default 'Garantia de 1 ano contra defeitos de fabricação e montagem.',
  nao_incluso_padrao text not null default 'Tampo de pedra, eletrodomésticos, iluminação e pontos elétricos',
  mostrar_preco_por_ambiente boolean not null default false,

  -- ferragens padrão (FKs adicionadas depois de criar ferragens)
  dobradica_padrao_id uuid,
  corredica_padrao_id uuid,
  puxador_padrao_id uuid,

  proximo_numero_orcamento int not null default 1,
  onboarding_concluido boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.membros (
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  papel text not null default 'dono' check (papel in ('dono', 'vendedor')),
  criado_em timestamptz not null default now(),
  primary key (empresa_id, user_id)
);
create index membros_user_id_idx on public.membros (user_id);

-- Empresas do usuário logado. SECURITY DEFINER evita recursão de RLS em membros.
create or replace function public.minhas_empresas()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select empresa_id from public.membros where user_id = (select auth.uid())
$$;

-- Onboarding: cria a empresa e o usuário como dono, numa transação.
create or replace function public.criar_empresa(p_nome text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'não autenticado' using errcode = '28000';
  end if;
  if exists (select 1 from public.membros where user_id = v_uid) then
    raise exception 'usuário já tem uma marcenaria' using errcode = '23505';
  end if;
  insert into public.empresas (nome) values (p_nome) returning id into v_id;
  insert into public.membros (empresa_id, user_id, papel) values (v_id, v_uid, 'dono');
  return v_id;
end $$;

-- ============================================================
-- Cadastros (todas com unique (id, empresa_id) para FKs compostas:
-- garante que uma linha só aponte para outra da MESMA empresa)
-- ============================================================

create table public.fitas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 120),
  largura_mm int not null default 22 check (largura_mm > 0),
  custo_metro_centavos int not null check (custo_metro_centavos >= 0),
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (id, empresa_id)
);

create table public.chapas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 120),
  tipo text not null default 'mdf' check (tipo in ('mdf', 'mdp', 'compensado', 'hdf', 'outro')),
  espessura_mm int not null check (espessura_mm > 0),
  comprimento_mm int not null default 2750 check (comprimento_mm > 0),
  largura_mm int not null default 1840 check (largura_mm > 0),
  cor_padrao text,
  custo_chapa_centavos int not null check (custo_chapa_centavos >= 0),
  fita_padrao_id uuid,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (id, empresa_id),
  foreign key (fita_padrao_id, empresa_id) references public.fitas (id, empresa_id)
);

create table public.ferragens (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 120),
  categoria text not null check (categoria in ('dobradica', 'corredica', 'puxador', 'pistao', 'pe', 'cabideiro', 'trilho', 'outro')),
  unidade text not null default 'un' check (unidade in ('un', 'par', 'm')),
  custo_centavos int not null check (custo_centavos >= 0),
  tamanho_mm int check (tamanho_mm > 0),
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (id, empresa_id)
);

alter table public.empresas
  add foreign key (dobradica_padrao_id, id) references public.ferragens (id, empresa_id),
  add foreign key (corredica_padrao_id, id) references public.ferragens (id, empresa_id),
  add foreign key (puxador_padrao_id, id) references public.ferragens (id, empresa_id);

create table public.servicos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 120),
  tipo_cobranca text not null check (tipo_cobranca in ('fixo', 'hora', 'km')),
  custo_centavos int not null check (custo_centavos >= 0),
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (id, empresa_id)
);

create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null check (length(trim(nome)) between 1 and 120),
  whatsapp text check (whatsapp ~ '^[0-9]{10,13}$'),
  cidade text,
  endereco_obra text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (id, empresa_id)
);

-- ============================================================
-- Orçamentos
-- ============================================================

create table public.orcamentos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  numero int not null,
  revisao int not null default 1 check (revisao >= 1),
  cliente_id uuid,
  titulo text not null check (length(trim(titulo)) between 1 and 160),
  status text not null default 'rascunho' check (status in ('rascunho', 'enviado', 'aprovado', 'recusado', 'expirado')),
  validade_ate date not null default (current_date + 7),
  token_publico text not null unique default encode(extensions.gen_random_bytes(32), 'hex'),
  -- condições
  entrada_bp int not null default 5000 check (entrada_bp between 0 and 10000),
  parcelas_texto text,
  prazo_dias_uteis int not null default 20 check (prazo_dias_uteis between 1 and 365),
  observacoes text,
  nao_incluso text,
  desconto_centavos int not null default 0 check (desconto_centavos >= 0),
  preco_manual_centavos int check (preco_manual_centavos > 0),
  -- detalhamento completo gravado pelo servidor (motor de cálculo)
  snapshot_totais jsonb,
  enviado_em timestamptz,
  aprovado_em timestamptz,
  aprovado_nome text,
  aprovado_user_agent text,
  orcamento_origem_id uuid,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (id, empresa_id),
  unique (empresa_id, numero, revisao),
  foreign key (cliente_id, empresa_id) references public.clientes (id, empresa_id),
  foreign key (orcamento_origem_id, empresa_id) references public.orcamentos (id, empresa_id)
);
create index orcamentos_empresa_status_idx on public.orcamentos (empresa_id, status, criado_em desc);

create table public.orcamento_ambientes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  orcamento_id uuid not null,
  nome text not null check (length(trim(nome)) between 1 and 80),
  ordem int not null default 0,
  criado_em timestamptz not null default now(),
  unique (id, empresa_id),
  foreign key (orcamento_id, empresa_id) references public.orcamentos (id, empresa_id) on delete cascade
);
create index orcamento_ambientes_orcamento_idx on public.orcamento_ambientes (orcamento_id);

create table public.orcamento_itens (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  ambiente_id uuid not null,
  tipo text not null check (tipo in ('modulo', 'livre', 'servico')),
  descricao text not null check (length(trim(descricao)) between 1 and 160),
  quantidade int not null default 1 check (quantidade > 0),
  parametros jsonb not null default '{}'::jsonb, -- validado por Zod (itemEntradaSchema)
  snapshot jsonb,                                -- peças geradas + preços usados (SnapshotItem)
  minutos_producao int not null default 0 check (minutos_producao >= 0),
  custo_total_centavos int not null default 0 check (custo_total_centavos >= 0),
  ordem int not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (id, empresa_id),
  foreign key (ambiente_id, empresa_id) references public.orcamento_ambientes (id, empresa_id) on delete cascade
);
create index orcamento_itens_ambiente_idx on public.orcamento_itens (ambiente_id);

create table public.orcamento_pecas_livres (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  item_id uuid not null,
  descricao text not null check (length(trim(descricao)) between 1 and 120),
  comprimento_mm int not null check (comprimento_mm > 0),
  largura_mm int not null check (largura_mm > 0),
  quantidade int not null default 1 check (quantidade > 0),
  chapa_id uuid not null,
  bordas jsonb not null default '{"comprimento": 0, "largura": 0}'::jsonb,
  criado_em timestamptz not null default now(),
  foreign key (item_id, empresa_id) references public.orcamento_itens (id, empresa_id) on delete cascade,
  foreign key (chapa_id, empresa_id) references public.chapas (id, empresa_id)
);
create index orcamento_pecas_livres_item_idx on public.orcamento_pecas_livres (item_id);

-- ============================================================
-- Regras de banco (triggers)
-- ============================================================

-- Número sequencial por empresa. O UPDATE trava a linha da empresa, então
-- dois orçamentos criados ao mesmo tempo nunca recebem o mesmo número.
-- Revisões passam o número explicitamente.
create or replace function public.numerar_orcamento()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.numero is null then
    update public.empresas
       set proximo_numero_orcamento = proximo_numero_orcamento + 1
     where id = new.empresa_id
    returning proximo_numero_orcamento - 1 into new.numero;
  end if;
  return new;
end $$;

create trigger orcamentos_numerar before insert on public.orcamentos
  for each row execute function public.numerar_orcamento();

-- Orçamento aprovado fica congelado: editar = criar nova revisão.
create or replace function public.bloquear_orcamento_aprovado()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status = 'aprovado' then
    raise exception 'Orçamento aprovado não pode ser alterado; crie uma nova revisão.' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger orcamentos_congelar before update or delete on public.orcamentos
  for each row execute function public.bloquear_orcamento_aprovado();

-- Filhos (ambientes, itens, peças) também não mudam se o orçamento estiver aprovado.
create or replace function public.status_do_orcamento(p_tabela text, p_ref uuid)
returns text language sql stable set search_path = '' as $$
  select o.status
    from public.orcamentos o
   where o.id = case p_tabela
     when 'orcamento_ambientes' then p_ref
     when 'orcamento_itens' then (select a.orcamento_id from public.orcamento_ambientes a where a.id = p_ref)
     else (select a.orcamento_id from public.orcamento_itens i
             join public.orcamento_ambientes a on a.id = i.ambiente_id
            where i.id = p_ref)
   end
$$;

create or replace function public.bloquear_filho_de_aprovado()
returns trigger language plpgsql set search_path = '' as $$
declare
  -- tg_argv[0] = coluna que aponta para o pai (orcamento_id, ambiente_id ou item_id)
  v_linha jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
begin
  if public.status_do_orcamento(tg_table_name, (v_linha ->> tg_argv[0])::uuid) = 'aprovado' then
    raise exception 'Orçamento aprovado não pode ser alterado; crie uma nova revisão.' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger ambientes_congelar before insert or update or delete on public.orcamento_ambientes
  for each row execute function public.bloquear_filho_de_aprovado('orcamento_id');
create trigger itens_congelar before insert or update or delete on public.orcamento_itens
  for each row execute function public.bloquear_filho_de_aprovado('ambiente_id');
create trigger pecas_congelar before insert or update or delete on public.orcamento_pecas_livres
  for each row execute function public.bloquear_filho_de_aprovado('item_id');

-- atualizado_em
create trigger empresas_tocar before update on public.empresas for each row execute function public.tocar_atualizado_em();
create trigger fitas_tocar before update on public.fitas for each row execute function public.tocar_atualizado_em();
create trigger chapas_tocar before update on public.chapas for each row execute function public.tocar_atualizado_em();
create trigger ferragens_tocar before update on public.ferragens for each row execute function public.tocar_atualizado_em();
create trigger servicos_tocar before update on public.servicos for each row execute function public.tocar_atualizado_em();
create trigger clientes_tocar before update on public.clientes for each row execute function public.tocar_atualizado_em();
create trigger orcamentos_tocar before update on public.orcamentos for each row execute function public.tocar_atualizado_em();
create trigger itens_tocar before update on public.orcamento_itens for each row execute function public.tocar_atualizado_em();
