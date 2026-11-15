-- ───────────────────────────────────────────────────────────────────────────
-- MÓDULO FINANZAS — gastos e ingresos en Bs, $, € o USDT con la tasa del
-- momento, categorías con presupuesto mensual y una instantánea diaria de
-- las tasas (BCV $, BCV €, Binance P2P) para ver su evolución.
-- Aditivo, no destructivo. Copiar y pegar en el editor SQL de Supabase.
-- ───────────────────────────────────────────────────────────────────────────

-- Ajustes de finanzas (uno por usuario)
create table if not exists public.finance_settings (
  user_id             uuid primary key references auth.users(id) on delete cascade,
  base_currency       text not null default 'USD' check (base_currency in ('USD', 'VES')),
  -- tasa con la que se convierten por defecto los montos en $ / USDT
  default_rate_source text not null default 'bcv_usd'
                      check (default_rate_source in ('bcv_usd', 'bcv_eur', 'binance', 'custom')),
  custom_rate         numeric(18,4),                  -- Bs por 1 $ (tasa personalizada)
  custom_rate_label   text not null default 'Personalizada',
  updated_at          timestamptz default now()
);

-- Categorías de gasto o de ingreso, con presupuesto mensual opcional (en $)
create table if not exists public.finance_categories (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  name           text not null,
  kind           text not null check (kind in ('income', 'expense')),
  icon           text not null default '💸',
  color          text not null default '#00F5FF',
  monthly_budget numeric(14,2) check (monthly_budget is null or monthly_budget > 0),
  archived       boolean not null default false,
  created_at     timestamptz default now()
);

create index if not exists finance_categories_user_idx on public.finance_categories (user_id, kind);

-- Movimientos. Se guarda la tasa usada y los montos ya convertidos para que el
-- histórico no cambie cuando suben las tasas.
create table if not exists public.finance_transactions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  kind            text not null check (kind in ('income', 'expense')),
  amount          numeric(18,2) not null check (amount > 0),
  currency        text not null check (currency in ('VES', 'USD', 'EUR', 'USDT')),
  rate_source     text not null check (rate_source in ('bcv_usd', 'bcv_eur', 'binance', 'custom')),
  rate            numeric(18,4) not null check (rate > 0),   -- Bs por 1 unidad de la moneda (1 si es VES)
  usd_rate        numeric(18,4) not null check (usd_rate > 0), -- Bs por 1 $ usado para el monto en $
  amount_ves      numeric(20,2) not null,
  amount_usd      numeric(18,2) not null,
  category_id     uuid references public.finance_categories(id) on delete set null,
  description     text,
  date            date not null default current_date,
  payment_method  text not null default 'efectivo'
                  check (payment_method in ('efectivo', 'pago_movil', 'transferencia', 'zelle', 'binance', 'tarjeta', 'otro')),
  savings_goal_id uuid references public.savings_goals(id) on delete set null,
  created_at      timestamptz default now()
);

create index if not exists finance_transactions_user_date_idx on public.finance_transactions (user_id, date desc);
create index if not exists finance_transactions_user_cat_idx  on public.finance_transactions (user_id, category_id);

-- Una instantánea de tasas por día (para la gráfica de evolución)
create table if not exists public.fx_rate_snapshots (
  user_id    uuid not null references auth.users(id) on delete cascade,
  date       date not null,
  bcv_usd    numeric(18,4),
  bcv_eur    numeric(18,4),
  binance    numeric(18,4),
  updated_at timestamptz default now(),
  primary key (user_id, date)
);

-- Seguridad: cada usuario solo ve y modifica sus propios datos
alter table public.finance_settings     enable row level security;
alter table public.finance_categories   enable row level security;
alter table public.finance_transactions enable row level security;
alter table public.fx_rate_snapshots    enable row level security;

drop policy if exists "finance_settings_owner" on public.finance_settings;
create policy "finance_settings_owner" on public.finance_settings
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "finance_categories_owner" on public.finance_categories;
create policy "finance_categories_owner" on public.finance_categories
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "finance_transactions_owner" on public.finance_transactions;
create policy "finance_transactions_owner" on public.finance_transactions
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "fx_rate_snapshots_owner" on public.fx_rate_snapshots;
create policy "fx_rate_snapshots_owner" on public.fx_rate_snapshots
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
