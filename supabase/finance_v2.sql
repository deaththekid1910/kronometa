-- ───────────────────────────────────────────────────────────────────────────
-- FINANZAS v2 — nuevos medios de pago (Zinli, Wally, AirTM, efectivo Bs/$),
-- cuentas de banco con saldo inicial y ajustes de entrada/salida.
-- Ejecutar DESPUÉS de supabase/finance.sql. Aditivo, no destructivo.
-- ───────────────────────────────────────────────────────────────────────────

-- 1) Medios de pago: "efectivo" se separa en efectivo Bs y efectivo $
alter table public.finance_transactions drop constraint if exists finance_transactions_payment_method_check;

update public.finance_transactions
   set payment_method = case when currency = 'VES' then 'efectivo_bs' else 'efectivo_usd' end
 where payment_method = 'efectivo';

alter table public.finance_transactions alter column payment_method set default 'efectivo_bs';
alter table public.finance_transactions add constraint finance_transactions_payment_method_check
  check (payment_method in (
    'efectivo_bs', 'efectivo_usd', 'pago_movil', 'transferencia', 'tarjeta',
    'zinli', 'wally', 'airtm', 'zelle', 'binance', 'otro'
  ));

-- 2) Cuentas de banco (se vinculan con tarjeta, pago móvil y transferencia)
create table if not exists public.bank_accounts (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  name            text not null,                        -- "Banesco nómina"
  bank            text not null default '',             -- "Banesco"
  currency        text not null default 'VES' check (currency in ('VES', 'USD')),
  initial_balance numeric(20,2) not null default 0,
  color           text not null default '#4D7CFF',
  is_default      boolean not null default false,
  archived        boolean not null default false,
  created_at      timestamptz default now()
);

create index if not exists bank_accounts_user_idx on public.bank_accounts (user_id);

-- Ajustes manuales del saldo (entradas y salidas que no son gastos ni ingresos)
create table if not exists public.bank_adjustments (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  account_id  uuid not null references public.bank_accounts(id) on delete cascade,
  kind        text not null check (kind in ('in', 'out')),
  amount      numeric(20,2) not null check (amount > 0),
  note        text,
  date        date not null default current_date,
  created_at  timestamptz default now()
);

create index if not exists bank_adjustments_account_idx on public.bank_adjustments (account_id, date desc);

-- Movimiento → cuenta de banco
alter table public.finance_transactions
  add column if not exists bank_account_id uuid references public.bank_accounts(id) on delete set null;

-- Seguridad
alter table public.bank_accounts    enable row level security;
alter table public.bank_adjustments enable row level security;

drop policy if exists "bank_accounts_owner" on public.bank_accounts;
create policy "bank_accounts_owner" on public.bank_accounts
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "bank_adjustments_owner" on public.bank_adjustments;
create policy "bank_adjustments_owner" on public.bank_adjustments
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Que la API vea las tablas nuevas de inmediato
notify pgrst, 'reload schema';
