-- ───────────────────────────────────────────────────────────────────────────
-- FINANZAS · DEUDAS — deudas con abonos.
-- Cada abono crea un gasto en finance_transactions (que descuenta el saldo de
-- la cuenta elegida) y queda enlazado aquí para el historial de la deuda.
-- Aditivo, no destructivo. Copiar y pegar en el editor SQL de Supabase.
-- ───────────────────────────────────────────────────────────────────────────

create table if not exists public.finance_debts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  name        text not null,
  amount      numeric(18,2) not null check (amount > 0),     -- monto total de la deuda
  currency    text not null default 'USD',                   -- VES · USD · EUR · USDT · USDC
  category_id uuid references public.finance_categories(id) on delete set null,
  icon        text not null default '🧾',
  color       text not null default '#FF8A00',
  note        text,
  status      text not null default 'open' check (status in ('open', 'paid')),
  paid_at     timestamptz,
  created_at  timestamptz not null default now()
);

create index if not exists finance_debts_user_idx on public.finance_debts (user_id, status);

alter table public.finance_debts enable row level security;
drop policy if exists "finance_debts own" on public.finance_debts;
create policy "finance_debts own" on public.finance_debts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.finance_debt_payments (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  debt_id        uuid not null references public.finance_debts(id) on delete cascade,
  amount         numeric(18,2) not null check (amount > 0),  -- en la moneda de la deuda
  account_id     uuid references public.bank_accounts(id) on delete set null,
  transaction_id uuid references public.finance_transactions(id) on delete set null,
  date           date not null default current_date,
  note           text,
  created_at     timestamptz not null default now()
);

create index if not exists finance_debt_payments_debt_idx on public.finance_debt_payments (debt_id, date desc);

alter table public.finance_debt_payments enable row level security;
drop policy if exists "finance_debt_payments own" on public.finance_debt_payments;
create policy "finance_debt_payments own" on public.finance_debt_payments
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
