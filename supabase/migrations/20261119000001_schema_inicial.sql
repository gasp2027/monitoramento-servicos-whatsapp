-- Schema inicial do Monitoramento de Serviços WhatsApp
create extension if not exists pgcrypto with schema extensions;

create or replace function public.set_updated_at() returns trigger language plpgsql
set search_path = public as $$ begin new.updated_at = now(); return new; end $$;

create table public.servicos (
  id text primary key,
  nome text not null,
  nome_reduzido text not null,
  orgao text not null default '',
  situacao text not null default 'ativo',
  inicio_monitoramento date not null default '2026-08-03',
  ordem integer not null default 1,
  observacao text not null default '',
  id_externo text unique,               -- idServico do LimeSurvey / catálogo
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.execucoes_diarias (
  id uuid primary key default gen_random_uuid(),
  data date not null,
  servico_id text not null references public.servicos(id) on delete cascade,
  quantidade integer not null default 0,
  origem text not null default 'planilha',
  observacao text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (data, servico_id)
);
create index execucoes_data_idx on public.execucoes_diarias (data);

create table public.avaliacoes (
  id uuid primary key default gen_random_uuid(),
  id_resposta text unique,              -- ID da resposta no LimeSurvey (evita duplicidade)
  data date not null,
  servico text not null,
  servico_original text not null default '',
  canal text not null default 'WhatsApp',
  nota_canal integer,
  nota_servico integer,
  canal_melhorar boolean[] not null default '{f,f,f,f}',
  canal_porque boolean[] not null default '{f,f,f,f}',
  canal_gostou boolean[] not null default '{f,f,f,f}',
  servico_melhorar boolean[] not null default '{f,f,f}',
  servico_porque boolean[] not null default '{f,f,f}',
  servico_gostou boolean[] not null default '{f,f,f}',
  comentario text not null default '',
  sentimento text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index avaliacoes_data_idx on public.avaliacoes (data);

create table public.dias_monitoramento (
  data date primary key,
  execucoes_status text not null default 'pendente',
  avaliacoes_status text not null default 'pendente',
  observacao text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger t_serv before update on public.servicos for each row execute function public.set_updated_at();
create trigger t_exec before update on public.execucoes_diarias for each row execute function public.set_updated_at();
create trigger t_aval before update on public.avaliacoes for each row execute function public.set_updated_at();
create trigger t_dias before update on public.dias_monitoramento for each row execute function public.set_updated_at();

-- Controle de acesso da aba Configurações (somente service_role)
create table public.config_emails (
  email text primary key check (email = lower(btrim(email))),
  administrador boolean not null default false,
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.config_senha (
  id integer primary key default 1 check (id = 1),
  hash text not null,
  alterada_em timestamptz not null default now(),
  alterada_por text
);
create table public.config_sessoes (
  token_hash text primary key,
  email text not null,
  administrador boolean not null,
  expira_em timestamptz not null,
  created_at timestamptz not null default now()
);
create table public.config_tentativas (
  chave text primary key,
  falhas integer not null default 0,
  bloqueado_ate timestamptz,
  atualizado_em timestamptz not null default now()
);
create table public.config_log (
  id bigint generated always as identity primary key,
  quando timestamptz not null default now(),
  email text,
  acao text not null,
  detalhe jsonb not null default '{}'
);
create table public.importacoes (
  id uuid primary key default gen_random_uuid(),
  quando timestamptz not null default now(),
  email text not null,
  arquivo text not null default '',
  datas date[] not null default '{}',
  resumo jsonb not null default '{}'
);

-- RLS: leitura pública apenas das tabelas do painel; escrita somente via service_role
alter table public.servicos enable row level security;
alter table public.execucoes_diarias enable row level security;
alter table public.avaliacoes enable row level security;
alter table public.dias_monitoramento enable row level security;
alter table public.config_emails enable row level security;
alter table public.config_senha enable row level security;
alter table public.config_sessoes enable row level security;
alter table public.config_tentativas enable row level security;
alter table public.config_log enable row level security;
alter table public.importacoes enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant select on public.servicos, public.execucoes_diarias, public.avaliacoes, public.dias_monitoramento to anon, authenticated;
create policy leitura_publica on public.servicos for select to anon, authenticated using (true);
create policy leitura_publica on public.execucoes_diarias for select to anon, authenticated using (true);
create policy leitura_publica on public.avaliacoes for select to anon, authenticated using (true);
create policy leitura_publica on public.dias_monitoramento for select to anon, authenticated using (true);

-- Importação atômica, chamada apenas pela Edge Function (service_role)
create or replace function public.config_importar(p jsonb, p_email text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s jsonb; e jsonb; a jsonb; d jsonb;
  n_exec_novas int := 0; n_exec_atual int := 0; n_exec_ign int := 0;
  n_av_novas int := 0; n_av_ign int := 0; n_serv int := 0;
  substituir boolean := coalesce((p->>'substituir')::boolean, false);
  v_datas date[] := '{}'; r int; v_antes int;
begin
  for s in select * from jsonb_array_elements(coalesce(p->'novos_servicos','[]')) loop
    insert into servicos (id, nome, nome_reduzido, orgao, inicio_monitoramento, ordem, id_externo)
    values (s->>'id', s->>'nome', coalesce(s->>'nome_reduzido', s->>'nome'), coalesce(s->>'orgao',''),
            (s->>'inicio_monitoramento')::date,
            coalesce((s->>'ordem')::int, (select coalesce(max(ordem),0)+1 from servicos)), s->>'id_externo')
    on conflict (id) do nothing;
    get diagnostics r = row_count; n_serv := n_serv + r;
  end loop;

  for e in select * from jsonb_array_elements(coalesce(p->'execucoes','[]')) loop
    select quantidade into v_antes from execucoes_diarias where data=(e->>'data')::date and servico_id=e->>'servico_id';
    if v_antes is null then
      insert into execucoes_diarias (data, servico_id, quantidade, origem)
      values ((e->>'data')::date, e->>'servico_id', (e->>'quantidade')::int, coalesce(e->>'origem','planilha'));
      n_exec_novas := n_exec_novas + 1;
    elsif substituir and v_antes <> (e->>'quantidade')::int then
      update execucoes_diarias set quantidade=(e->>'quantidade')::int
      where data=(e->>'data')::date and servico_id=e->>'servico_id';
      n_exec_atual := n_exec_atual + 1;
    else
      n_exec_ign := n_exec_ign + 1;
    end if;
    if not ((e->>'data')::date = any(v_datas)) then v_datas := v_datas || (e->>'data')::date; end if;
  end loop;

  for a in select * from jsonb_array_elements(coalesce(p->'avaliacoes','[]')) loop
    insert into avaliacoes (id, id_resposta, data, servico, servico_original, canal, nota_canal, nota_servico,
      canal_melhorar, canal_porque, canal_gostou, servico_melhorar, servico_porque, servico_gostou, comentario, sentimento)
    values (coalesce((a->>'id')::uuid, gen_random_uuid()), nullif(a->>'id_resposta',''), (a->>'data')::date,
      a->>'servico', coalesce(a->>'servico_original',''), coalesce(a->>'canal','WhatsApp'),
      (a->>'nota_canal')::int, (a->>'nota_servico')::int,
      array(select (x)::boolean from jsonb_array_elements_text(a->'canal_melhorar') x),
      array(select (x)::boolean from jsonb_array_elements_text(a->'canal_porque') x),
      array(select (x)::boolean from jsonb_array_elements_text(a->'canal_gostou') x),
      array(select (x)::boolean from jsonb_array_elements_text(a->'servico_melhorar') x),
      array(select (x)::boolean from jsonb_array_elements_text(a->'servico_porque') x),
      array(select (x)::boolean from jsonb_array_elements_text(a->'servico_gostou') x),
      coalesce(a->>'comentario',''), nullif(a->>'sentimento',''))
    on conflict do nothing;
    get diagnostics r = row_count;
    if r = 1 then n_av_novas := n_av_novas + 1; else n_av_ign := n_av_ign + 1; end if;
    if not ((a->>'data')::date = any(v_datas)) then v_datas := v_datas || (a->>'data')::date; end if;
  end loop;

  for d in select * from jsonb_array_elements(coalesce(p->'dias','[]')) loop
    insert into dias_monitoramento (data, execucoes_status, avaliacoes_status)
    values ((d->>'data')::date, coalesce(d->>'execucoes_status','concluido'), coalesce(d->>'avaliacoes_status','concluido'))
    on conflict (data) do update set execucoes_status = excluded.execucoes_status,
      avaliacoes_status = excluded.avaliacoes_status;
  end loop;

  v_datas := (select coalesce(array_agg(x order by x), '{}') from unnest(v_datas) x);
  if coalesce((p->>'registrar')::boolean, true) then
    insert into importacoes (email, arquivo, datas, resumo)
    values (p_email, coalesce(p->>'arquivo',''), v_datas, jsonb_build_object(
      'servicos_novos', n_serv, 'execucoes_novas', n_exec_novas, 'execucoes_atualizadas', n_exec_atual,
      'execucoes_ignoradas', n_exec_ign, 'avaliacoes_novas', n_av_novas, 'avaliacoes_ignoradas', n_av_ign));
  end if;

  return jsonb_build_object('servicos_novos', n_serv, 'execucoes_novas', n_exec_novas,
    'execucoes_atualizadas', n_exec_atual, 'execucoes_ignoradas', n_exec_ign,
    'avaliacoes_novas', n_av_novas, 'avaliacoes_ignoradas', n_av_ign);
end $$;

revoke all on function public.config_importar(jsonb, text) from public, anon, authenticated;
grant execute on function public.config_importar(jsonb, text) to service_role;
grant all on all tables in schema public to service_role;
