-- ───────────────────────────────────────────────────────────────────────────
-- FINANZAS v3 — cuentas para TODOS los medios: bancos (Bs), Binance (USDT),
-- AirTM / Zinli / Wally / Zelle ($), efectivo Bs y $, USDC.
-- Cada cuenta se vincula con uno o varios medios de pago; cada gasto o
-- ingreso con ese medio mueve su saldo. Ejecutar DESPUÉS de finance_v2.sql.
-- ───────────────────────────────────────────────────────────────────────────

-- Monedas de las cuentas
alter table public.bank_accounts drop constraint if exists bank_accounts_currency_check;
alter table public.bank_accounts add constraint bank_accounts_currency_check
  check (currency in ('VES', 'USD', 'USDT', 'USDC'));

-- Tipo de cuenta y medios de pago vinculados
alter table public.bank_accounts add column if not exists kind text not null default 'bank';
alter table public.bank_accounts drop constraint if exists bank_accounts_kind_check;
alter table public.bank_accounts add constraint bank_accounts_kind_check check (kind in ('bank', 'wallet', 'cash'));

alter table public.bank_accounts add column if not exists methods text[] not null
  default array['pago_movil', 'transferencia', 'tarjeta'];

-- Movimientos en USDC
alter table public.finance_transactions drop constraint if exists finance_transactions_currency_check;
alter table public.finance_transactions add constraint finance_transactions_currency_check
  check (currency in ('VES', 'USD', 'EUR', 'USDT', 'USDC'));

notify pgrst, 'reload schema';
