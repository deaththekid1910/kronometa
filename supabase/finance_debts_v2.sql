-- ───────────────────────────────────────────────────────────────────────────
-- FINANZAS · DEUDAS v2 — fecha de vencimiento y fecha de alerta (opcionales).
-- Aditivo, no destructivo. Requiere haber ejecutado antes finance_debts.sql.
-- Copiar y pegar en el editor SQL de Supabase.
-- ───────────────────────────────────────────────────────────────────────────

alter table public.finance_debts
  add column if not exists due_date   date,   -- día en que vence la deuda
  add column if not exists alert_date date;   -- día en que avisar (p. ej. 2 días antes)

-- Para que el aviso diario encuentre rápido las deudas abiertas con fecha
create index if not exists finance_debts_dates_idx
  on public.finance_debts (user_id, status, due_date, alert_date);

-- Refresca la caché de columnas de la API
notify pgrst, 'reload schema';
