-- ───────────────────────────────────────────────────────────────────────────
-- HORARIO · APROBACIÓN — respuesta «¿lo cumpliste? sí / no» de cada bloque
-- en cada día. Se responde en la app o con los botones de la notificación.
-- Aditivo, no destructivo. Copiar y pegar en el editor SQL de Supabase.
-- ───────────────────────────────────────────────────────────────────────────

create table if not exists public.schedule_checks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  block_id    uuid not null references public.schedule_blocks(id) on delete cascade,
  date        date not null,                       -- día local del bloque
  done        boolean not null,                    -- true = cumplido · false = no cumplido
  source      text not null default 'app',         -- 'app' o 'push'
  answered_at timestamptz not null default now(),
  unique (block_id, date)
);

create index if not exists schedule_checks_user_idx on public.schedule_checks (user_id, date desc);

alter table public.schedule_checks enable row level security;

drop policy if exists "schedule_checks_owner" on public.schedule_checks;
create policy "schedule_checks_owner"
  on public.schedule_checks
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
