# Plan 001 — Finanzas: saldos correctos, Bs congelados, categorías, historial, estado de resultados y movimientos

Estado: ✅ Ejecutado (ver commit «feat: Finanzas con saldos por moneda…») · Diseñó: Opus 5.5 (2026-12-07) · Ejecuta: Sonnet 5.5

> Reglas del usuario que aplican (ver `~/.claude/CLAUDE.md`): todo texto visible en **español**;
> **lo que ya funciona no se toca** (no cambiar qué dato se muestra ni de dónde sale salvo lo pedido aquí);
> al terminar y verificar → commit + push **sin preguntar**. Next.js de este repo tiene cambios: leer
> `node_modules/next/dist/docs/` antes de tocar APIs de Next.

## Archivos clave

- `src/app/(dashboard)/finance/page.tsx` — página, pestañas (`summary`, `movements`, `reports`, `bank`, `budgets`, `settings`), filtros.
- `src/lib/finance.ts` — `convert` (l.127), `txInAccount` (l.334), `bankSummary` (l.346), `monthRange` (l.368), `emptyFilters` (l.402), `valueGetter` (l.412), `applyFilters` (l.418), `totals` (l.442), `byCategory` (l.457).
- `src/components/finance/BankTab.tsx` — tarjeta "SALDO TOTAL EN TUS CUENTAS" (l.59-75).
- `src/components/finance/TransactionList.tsx`, `TransactionModal.tsx`, `CategoryModal.tsx`, `ReportsTab.tsx`, `SettingsTab.tsx`.
- `src/types/finance.ts`, `supabase/finance*.sql`.

---

## 1. Saldo total no coincide con la cuenta corriente

**Causa encontrada** (`BankTab.tsx` l.59-66): `totalVes` suma **todas** las cuentas activas (banco, Binance,
AirTM, Zinli, efectivo…) y convierte las cuentas en $/USDT a Bs con la **tasa de hoy**. Por eso el número
no es el de la cuenta corriente y además cambia cada día con la tasa.

Posibles causas adicionales a comprobar con datos reales (consultar Supabase, solo lectura):
- Movimientos viejos vinculados después (`linkTransactions`) que ya estaban incluidos en el `initial_balance` → se cuentan dos veces.
- Movimientos en $ cargados a una cuenta en Bs: `txInAccount` usa `amount_ves` (correcto, congelado), pero confirmar que existe.
- Ajustes (`bank_adjustments`) duplicados.

**Cambios:**
1. Reemplazar el total único por **totales por moneda**, sin convertir:
   - "Total en bolívares": suma exacta de cuentas `VES`.
   - "Total en divisas": suma de cuentas `USD`/`USDT`/`USDC` (mostrar USD y USDT por separado si ambos existen).
   - Debajo, en gris y pequeño, el equivalente opcional "≈ X a tasa del día (referencial)". Nunca usarlo como saldo.
2. En cada tarjeta de cuenta, agregar un desglose plegable "¿De dónde sale este saldo?":
   saldo inicial + ingresos − gastos + ajustes (+) − ajustes (−) = saldo, con la lista de movimientos que suman.
   Así el usuario ve por qué no cuadra y puede corregir.
3. Si se confirma doble conteo por vinculación: al vincular movimientos con fecha **anterior** a la creación
   de la cuenta, avisar ("ya podrían estar incluidos en tu saldo inicial") y ofrecer no vincularlos.

## 2. Los saldos en Bs NO deben cambiar con la tasa

Regla: si se ingresan 100.000 Bs, son 100.000 Bs hasta que entre o salga dinero.

- Auditar todo lugar que muestre saldo/monto en Bs y asegurar que use `amount_ves` / `amount` congelado,
  **nunca** `amount_usd * tasaDeHoy`. Revisar en particular `valueGetter(base, atToday=true, …)` y cualquier
  uso con `atToday` (buscar `valueGetter(` y `todayUsd` en todo `src/`).
- Montos en Bs mostrados siempre en Bs; el equivalente en $ solo como dato secundario referencial.
- Cuentas en Bs: saldo = `initial_balance + Σ amount_ves (ingresos) − Σ amount_ves (gastos) ± ajustes`. Ya es así en
  `bankSummary`; no tocar, solo verificar con un caso de prueba.
- Si la moneda base es USD, el resumen general debe mostrar Bs y $ por separado (no convertir los Bs a $ como total).

## 3. Sección de Categorías (con iconos) dentro de Finanzas

Ya existen `CategoryModal.tsx`, `createCategory`, `updateCategory`, `FIN_ICONS`/`ICON_GROUPS`. Hoy se gestionan
probablemente desde `SettingsTab`. Hacer:
1. Nueva pestaña **"Categorías"** (agregar `'categories'` al tipo `Tab` y a la lista válida de `page.tsx` l.78).
2. Dos columnas/secciones: **Ingresos** y **Gastos**; cada categoría con icono, color, nombre, presupuesto mensual (gastos).
3. Crear, editar, archivar (no borrar si tiene movimientos; si la tabla no tiene `archived`, agregar columna con SQL nuevo `supabase/finance_v4.sql`, idempotente).
4. En `TransactionModal` el selector de categoría debe mostrar icono + nombre, filtrado por tipo (ingreso/gasto),
   y un botón "+ Nueva categoría" que abre `CategoryModal` sin perder el formulario.

## 4. Historial por categoría (desplegable)

Nueva pestaña **"Historial"** (o sección en Categorías):
- Selector de período (reutilizar `RANGE_PRESETS`/`presetRange`, por defecto "Todo").
- Lista de categorías agrupadas en Ingresos / Gastos con: icono, nombre, **total**, nº de movimientos, % del total.
  Reutilizar `byCategory`. Incluir "Sin categoría".
- Cada fila es un acordeón: al abrir muestra **todos** sus movimientos (fecha, descripción, cuenta, monto) usando
  `TransactionList` con editar/eliminar.
- Totales separados por moneda (Bs y $), según regla 2.

## 5. Estado de resultados

Nueva pestaña **"Resultados"** (formato contable simple, por período, por defecto el mes actual):

```
INGRESOS
  Categoría A ............ X
  Categoría B ............ X
  Total ingresos ......... X
GASTOS
  Categoría C ............ X
  ...
  Total gastos ........... X
RESULTADO NETO (ganancia/pérdida) .. X   (margen % = neto / ingresos)
```
- Excluir ajustes de cuenta y transferencias entre cuentas propias (no son ingreso ni gasto).
- Mostrar en Bs y en $ por separado (montos congelados de cada movimiento), sin mezclar.
- Comparativo opcional con el período anterior (columna "mes anterior" y variación %).
- Botón exportar PDF/Excel reutilizando `src/lib/financeExport.ts` si es sencillo; si no, dejarlo como pendiente anotado.

## 6. Pestaña Movimientos no muestra nada

**Sospecha principal:** el filtro inicial `emptyFilters()` limita al **mes actual** (`monthRange(0)`), así que
si los movimientos son de meses anteriores la lista sale vacía sin explicación. Comprobar también:
- Formato de `t.date` en BD (¿`YYYY-MM-DD` o timestamp ISO? si es ISO, `t.date <= f.to` falla el último día).
- Que `TransactionList` no tenga un `limit` o condición que oculte todo.
- Errores en consola al abrir la pestaña.

**Cambios:**
1. Filtro por defecto de Movimientos = **"Todo"** (o recordar el último usado), y mostrar arriba el período activo.
2. Si hay 0 resultados pero sí hay movimientos: mensaje "No hay movimientos en este período/filtro" + botón "Ver todos" que limpia filtros.
3. Normalizar comparaciones de fecha con `t.date.slice(0, 10)` en `applyFilters` si la BD guarda timestamps.

## 7. Orden de ejecución sugerido

1. Punto 6 (Movimientos) — rápido y desbloquea ver los datos.
2. Puntos 1 y 2 (saldos) — con consulta real de datos para confirmar la causa.
3. Punto 3 (Categorías) → 4 (Historial) → 5 (Resultados).

## Criterios de aceptación

- [ ] Movimientos muestra los movimientos existentes al abrir la pestaña.
- [ ] El saldo de la cuenta corriente en Bs coincide con lo que el usuario tiene en su banco (tras revisar el desglose).
- [ ] Cambiar la tasa del día **no altera** ningún saldo ni total en Bs.
- [ ] Totales por moneda separados; el equivalente convertido aparece solo como referencia.
- [ ] Pestaña Categorías con iconos; se puede crear/editar y vincular al registrar ingreso/gasto.
- [ ] Historial por categoría con total y acordeón con todos sus movimientos.
- [ ] Estado de resultados con ingresos, gastos y resultado neto del período.
- [ ] Nada de lo que ya funcionaba cambia (comparar pestañas Resumen, Reportes, Bancos, Presupuestos antes/después).

## Verificación (Sonnet)

1. `npx tsc --noEmit` y `npm run lint` en verde.
2. Levantar con `preview_start` y probar en el navegador: Movimientos, Bancos (forzar otra tasa y confirmar que Bs no cambian), Categorías, Historial, Resultados, registrar un gasto con categoría nueva.
3. Si hay SQL nuevo (`finance_v4.sql`), dejarlo idempotente y avisar al usuario que debe ejecutarlo en Supabase.
4. Commit (mensaje en español) + push sin preguntar; marcar este plan como `✅ Ejecutado` con el hash del commit.
