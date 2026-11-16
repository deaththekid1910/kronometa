-- ───────────────────────────────────────────────────────────────────────────
-- NOTIFICACIONES PUSH REALES — avisos aunque la app esté cerrada.
-- 1) push_subscriptions: un registro por dispositivo (PC, teléfono…).
-- 2) push_sent_log: evita enviar el mismo recordatorio dos veces.
-- Aditivo, no destructivo. Copiar y pegar en el editor SQL de Supabase.
-- (La programación cada minuto con pg_cron va aparte: ver push_cron.sql,
--  que contiene el secreto y NO se sube al repositorio.)
-- ───────────────────────────────────────────────────────────────────────────

create table if not exists public.push_subscriptions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  endpoint     text not null unique,
  p256dh       text not null,
  auth         text not null,
  timezone     text not null default 'America/Caracas',
  user_agent   text,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx
  on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "push_subscriptions own" on public.push_subscriptions;
create policy "push_subscriptions own" on public.push_subscriptions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Registro de envíos (solo lo usa el servidor con la service_role key).
create table if not exists public.push_sent_log (
  key     text primary key,            -- user_id:fecha_local:recordatorio
  sent_at timestamptz not null default now()
);

alter table public.push_sent_log enable row level security;
-- Sin políticas: nadie con la anon key puede leer ni escribir.

-- Extensiones para el programador (se activan aquí; el job va en push_cron.sql)
create extension if not exists pg_cron;
create extension if not exists pg_net;
