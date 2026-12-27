import { createClient } from "@/lib/supabase/server";

import {
  buildAccountBalanceViews,
  buildDebtBalanceViews,
  buildDebtPaymentHistory,
  getNetWorth,
} from "./balances.ts";
import {
  buildBudgetLines,
  getBudgetAlert,
  getMonthExpenseTotal,
  getMonthIncomeTotal,
  getTotalBudgetAvailable,
} from "./budget.ts";
import {
  FINANCE_ACCOUNT_KIND_LABELS,
  FINANCE_DEBT_STATUS_LABELS,
  FINANCE_MONTH_STATUS_LABELS,
  isExpenseCategory,
  RESERVED_CATEGORY_IDS,
  sortCategories,
} from "./catalog.ts";
import { buildClosurePreview } from "./closures.ts";
import {
  formatDateLong,
  formatMonthLabel,
  getBogotaCurrentMonthStart,
  getBogotaTodayIso,
  getMonthKeyFromStart,
  getNextMonthStart,
  getPreviousMonthStart,
  isValidMonthStart,
} from "./dates.ts";
import type {
  BudgetLineView,
  ClosurePreview,
  FinanceAccountRow,
  FinanceAccountsData,
  FinanceBudgetData,
  FinanceCategoriesData,
  FinanceCategoryRow,
  FinanceClosingData,
  FinanceDebtRow,
  FinanceDebtsData,
  FinanceMonthBudgetRow,
  FinanceMonthClosureLineRow,
  FinanceMonthClosureRow,
  FinanceMonthOption,
  FinanceMonthRow,
  FinanceMonthStatus,
  FinanceMonthSummary,
  FinanceMovementFormData,
  FinanceMovementListData,
  FinanceMovementRow,
  FinanceOverviewData,
  FinanceReportCategory,
  FinanceReportData,
  FinanceReportDebt,
  FinanceReportsData,
  TodayFinanceSummary,
} from "./types.ts";

export type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

const CATEGORY_SELECT =
  "id, name, is_expense, system_key, archived_at, created_by, created_at, updated_at";
const MONTH_SELECT =
  "month_start, status, closed_on, closed_by, closed_by_name, created_at, updated_at";
const BUDGET_SELECT =
  "month_start, category_id, base_amount, adjustment, created_at, updated_at";
const ACCOUNT_SELECT =
  "id, name, kind, initial_balance, archived_at, created_by, created_at, updated_at";
const DEBT_SELECT =
  "id, name, initial_amount, installment_amount, due_date, notes, created_by, created_at, updated_at";
const MOVEMENT_SELECT =
  "id, month_start, occurred_on, kind, amount, description, account_id, destination_account_id, category_id, debt_id, principal_amount, interest_amount, is_adjustment, source_month, created_by, created_by_name, created_at, updated_at, voided_at, voided_by, voided_by_name";
const CLOSURE_SELECT =
  "month_start, closed_on, closed_by, closed_by_name, income_total, expense_total, available_total, surplus_total, savings_accumulated, net_worth, created_at";
const CLOSURE_LINE_SELECT =
  "month_start, category_id, category_name, budget_available, spent, surplus, excess, next_adjustment, created_at";

function toNumber(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeMonthRow(row: FinanceMonthRow): FinanceMonthRow {
  return { ...row };
}

function normalizeCategoryRow(row: FinanceCategoryRow): FinanceCategoryRow {
  return { ...row };
}

function normalizeBudgetRow(row: FinanceMonthBudgetRow): FinanceMonthBudgetRow {
  return {
    ...row,
    base_amount: toNumber(row.base_amount),
    adjustment: toNumber(row.adjustment),
  };
}

function normalizeAccountRow(row: FinanceAccountRow): FinanceAccountRow {
  return { ...row, initial_balance: toNumber(row.initial_balance) };
}

function normalizeDebtRow(row: FinanceDebtRow): FinanceDebtRow {
  return {
    ...row,
    initial_amount: toNumber(row.initial_amount),
    installment_amount:
      row.installment_amount === null ? null : toNumber(row.installment_amount),
  };
}

function normalizeMovementRow(row: FinanceMovementRow): FinanceMovementRow {
  return {
    ...row,
    amount: toNumber(row.amount),
    principal_amount:
      row.principal_amount === null ? null : toNumber(row.principal_amount),
    interest_amount:
      row.interest_amount === null ? null : toNumber(row.interest_amount),
  };
}

function normalizeClosureRow(row: FinanceMonthClosureRow): FinanceMonthClosureRow {
  return {
    ...row,
    income_total: toNumber(row.income_total),
    expense_total: toNumber(row.expense_total),
    available_total: toNumber(row.available_total),
    surplus_total: toNumber(row.surplus_total),
    savings_accumulated: toNumber(row.savings_accumulated),
    net_worth: toNumber(row.net_worth),
  };
}

function normalizeClosureLineRow(
  row: FinanceMonthClosureLineRow,
): FinanceMonthClosureLineRow {
  return {
    ...row,
    budget_available: toNumber(row.budget_available),
    spent: toNumber(row.spent),
    surplus: toNumber(row.surplus),
    excess: toNumber(row.excess),
    next_adjustment: toNumber(row.next_adjustment),
  };
}

function throwLoadError(): never {
  throw new Error("No se pudieron cargar los datos de Finanzas.");
}

/**
 * Garantiza que exista el mes calendario actual si aún no hay un mes abierto.
 * Es idempotente y no modifica meses existentes.
 */
export async function ensureCurrentFinanceMonth(
  supabase: SupabaseServerClient,
): Promise<void> {
  const { error } = await supabase.rpc("finance_ensure_current_month");
  if (error) {
    throwLoadError();
  }
}

export async function loadFinanceMonths(
  supabase: SupabaseServerClient,
): Promise<FinanceMonthRow[]> {
  const { data, error } = await supabase
    .from("finance_months")
    .select(MONTH_SELECT)
    .order("month_start", { ascending: false });
  if (error) {
    throwLoadError();
  }
  return ((data ?? []) as FinanceMonthRow[]).map(normalizeMonthRow);
}

export function toFinanceMonthOptions(
  months: readonly FinanceMonthRow[],
): FinanceMonthOption[] {
  return [...months]
    .sort((a, b) => b.month_start.localeCompare(a.month_start))
    .map((month) => ({
      monthStart: month.month_start,
      monthKey: getMonthKeyFromStart(month.month_start),
      label: formatMonthLabel(month.month_start),
      status: month.status,
      isOpen: month.status === "abierto",
      closedOn: month.closed_on,
    }));
}

export function normalizeFinanceMonthParam(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}$/.test(trimmed)) {
    const candidate = `${trimmed}-01`;
    return isValidMonthStart(candidate) ? candidate : null;
  }
  if (/^\d{4}-\d{2}-01$/.test(trimmed) && isValidMonthStart(trimmed)) {
    return trimmed;
  }
  return null;
}

/**
 * Normaliza `?mes` al mes abierto, o al más reciente disponible, cuando el
 * parámetro falta, es inválido o no existe en el historial.
 */
export function resolveFinanceMonthStart(
  months: readonly FinanceMonthRow[],
  requested: string | null | undefined,
): string {
  const requestedStart = normalizeFinanceMonthParam(requested);
  if (requestedStart && months.some((month) => month.month_start === requestedStart)) {
    return requestedStart;
  }
  const openMonth = months.find((month) => month.status === "abierto");
  if (openMonth) {
    return openMonth.month_start;
  }
  const latest = [...months].sort((a, b) =>
    b.month_start.localeCompare(a.month_start),
  )[0];
  return latest?.month_start ?? getBogotaCurrentMonthStart();
}

async function loadCategoryRows(
  supabase: SupabaseServerClient,
): Promise<FinanceCategoryRow[]> {
  const { data, error } = await supabase
    .from("finance_categories")
    .select(CATEGORY_SELECT)
    .order("name", { ascending: true });
  if (error) {
    throwLoadError();
  }
  return sortCategories(
    ((data ?? []) as FinanceCategoryRow[]).map(normalizeCategoryRow),
  );
}

async function loadAccountRows(
  supabase: SupabaseServerClient,
): Promise<FinanceAccountRow[]> {
  const { data, error } = await supabase
    .from("finance_accounts")
    .select(ACCOUNT_SELECT)
    .order("name", { ascending: true });
  if (error) {
    throwLoadError();
  }
  return ((data ?? []) as FinanceAccountRow[]).map(normalizeAccountRow);
}

async function loadDebtRows(
  supabase: SupabaseServerClient,
): Promise<FinanceDebtRow[]> {
  const { data, error } = await supabase
    .from("finance_debts")
    .select(DEBT_SELECT)
    .order("name", { ascending: true });
  if (error) {
    throwLoadError();
  }
  return ((data ?? []) as FinanceDebtRow[]).map(normalizeDebtRow);
}

async function loadAllMovementRows(
  supabase: SupabaseServerClient,
): Promise<FinanceMovementRow[]> {
  const { data, error } = await supabase
    .from("finance_movements")
    .select(MOVEMENT_SELECT)
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) {
    throwLoadError();
  }
  return ((data ?? []) as FinanceMovementRow[]).map(normalizeMovementRow);
}

async function loadMonthRow(
  supabase: SupabaseServerClient,
  monthStart: string,
): Promise<FinanceMonthRow> {
  if (!isValidMonthStart(monthStart)) {
    throw new Error("El mes seleccionado no es válido.");
  }
  const { data, error } = await supabase
    .from("finance_months")
    .select(MONTH_SELECT)
    .eq("month_start", monthStart)
    .maybeSingle();
  if (error) {
    throwLoadError();
  }
  if (!data) {
    throw new Error("El mes seleccionado no existe.");
  }
  return normalizeMonthRow(data as FinanceMonthRow);
}

async function loadClosureRow(
  supabase: SupabaseServerClient,
  monthStart: string,
): Promise<FinanceMonthClosureRow | null> {
  const { data, error } = await supabase
    .from("finance_month_closures")
    .select(CLOSURE_SELECT)
    .eq("month_start", monthStart)
    .maybeSingle();
  if (error) {
    throwLoadError();
  }
  return data ? normalizeClosureRow(data as FinanceMonthClosureRow) : null;
}

async function loadClosureLines(
  supabase: SupabaseServerClient,
  monthStart: string,
): Promise<FinanceMonthClosureLineRow[]> {
  const { data, error } = await supabase
    .from("finance_month_closure_lines")
    .select(CLOSURE_LINE_SELECT)
    .eq("month_start", monthStart);
  if (error) {
    throwLoadError();
  }
  return ((data ?? []) as FinanceMonthClosureLineRow[])
    .map(normalizeClosureLineRow)
    .sort(compareClosureLines);
}

async function loadAllClosureRows(
  supabase: SupabaseServerClient,
): Promise<FinanceMonthClosureRow[]> {
  const { data, error } = await supabase
    .from("finance_month_closures")
    .select(CLOSURE_SELECT)
    .order("month_start", { ascending: false });
  if (error) {
    throwLoadError();
  }
  return ((data ?? []) as FinanceMonthClosureRow[]).map(normalizeClosureRow);
}

function compareClosureLines(
  a: Pick<FinanceMonthClosureLineRow, "category_id" | "category_name">,
  b: Pick<FinanceMonthClosureLineRow, "category_id" | "category_name">,
): number {
  const aReserved = a.category_id === RESERVED_CATEGORY_IDS.imprevistos ? 0 : 1;
  const bReserved = b.category_id === RESERVED_CATEGORY_IDS.imprevistos ? 0 : 1;
  if (aReserved !== bReserved) {
    return aReserved - bReserved;
  }
  return a.category_name.localeCompare(b.category_name, "es-CO", {
    sensitivity: "base",
  });
}

function closureLinesToBudgetLines(
  lines: readonly FinanceMonthClosureLineRow[],
): BudgetLineView[] {
  return lines.map((line) => {
    const available = line.budget_available;
    const alert = getBudgetAlert(available, line.spent);
    return {
      categoryId: line.category_id,
      categoryName: line.category_name,
      isReserved: line.category_id === RESERVED_CATEGORY_IDS.imprevistos,
      isArchived: false,
      baseAmount: available,
      adjustment: 0,
      available,
      spent: line.spent,
      remaining: available - line.spent,
      usagePercent: alert.usagePercent,
      alertState: alert.state,
      alertLabel: alert.label,
    };
  });
}

function buildClosedSummary(
  monthStart: string,
  closure: FinanceMonthClosureRow,
  closureLines: readonly FinanceMonthClosureLineRow[],
): FinanceMonthSummary {
  return {
    monthStart,
    status: "cerrado",
    incomeTotal: closure.income_total,
    expenseTotal: closure.expense_total,
    availableTotal: closure.available_total,
    availableBalance: closure.available_total - closure.expense_total,
    savingsAccumulated: closure.savings_accumulated,
    netWorth: closure.net_worth,
    budgetLines: closureLinesToBudgetLines(closureLines),
  };
}

function buildOpenSummary(input: {
  monthStart: string;
  categories: readonly FinanceCategoryRow[];
  budgets: readonly FinanceMonthBudgetRow[];
  monthMovements: readonly FinanceMovementRow[];
  allMovements: readonly FinanceMovementRow[];
  accounts: readonly FinanceAccountRow[];
  debts: readonly FinanceDebtRow[];
  closures: readonly FinanceMonthClosureRow[];
}): FinanceMonthSummary {
  const monthBudgets = input.budgets.filter(
    (budget) => budget.month_start === input.monthStart,
  );
  const availableTotal = getTotalBudgetAvailable(monthBudgets);
  const expenseTotal = getMonthExpenseTotal(input.monthMovements);
  const incomeTotal = getMonthIncomeTotal(input.monthMovements);
  return {
    monthStart: input.monthStart,
    status: "abierto",
    incomeTotal,
    expenseTotal,
    availableTotal,
    availableBalance: availableTotal - expenseTotal,
    savingsAccumulated: input.closures.reduce(
      (total, closure) => total + closure.surplus_total,
      0,
    ),
    netWorth: getNetWorth(input.accounts, input.debts, input.allMovements),
    budgetLines: buildBudgetLines(
      input.categories,
      input.budgets,
      input.monthMovements,
      input.monthStart,
      { includeActiveZero: true },
    ),
  };
}

/**
 * Resumen mensual: cálculos en vivo para meses abiertos y valores/nombres
 * congelados del cierre para meses cerrados.
 */
export async function getFinanceSummary(
  supabase: SupabaseServerClient,
  monthStart: string,
): Promise<FinanceMonthSummary> {
  const month = await loadMonthRow(supabase, monthStart);

  if (month.status === "cerrado") {
    const [closure, closureLines] = await Promise.all([
      loadClosureRow(supabase, monthStart),
      loadClosureLines(supabase, monthStart),
    ]);
    if (!closure) {
      throw new Error("No se encontró el cierre del mes seleccionado.");
    }
    return buildClosedSummary(monthStart, closure, closureLines);
  }

  const [
    categories,
    budgetsResult,
    allMovements,
    accounts,
    debts,
    closures,
  ] = await Promise.all([
    loadCategoryRows(supabase),
    supabase.from("finance_month_budgets").select(BUDGET_SELECT).eq(
      "month_start",
      monthStart,
    ),
    loadAllMovementRows(supabase),
    loadAccountRows(supabase),
    loadDebtRows(supabase),
    loadAllClosureRows(supabase),
  ]);

  if (budgetsResult.error) {
    throwLoadError();
  }
  const budgets = ((budgetsResult.data ?? []) as FinanceMonthBudgetRow[]).map(
    normalizeBudgetRow,
  );
  const monthMovements = allMovements.filter(
    (movement) => movement.month_start === monthStart,
  );

  return buildOpenSummary({
    monthStart,
    categories,
    budgets,
    monthMovements,
    allMovements,
    accounts,
    debts,
    closures,
  });
}

/**
 * Datos completos de la portada `/finanzas`: asegura el mes actual, carga los
 * meses disponibles y resuelve el mes seleccionado.
 */
export async function getFinanceOverview(
  supabase: SupabaseServerClient,
  requestedMonth?: string | null,
): Promise<FinanceOverviewData> {
  await ensureCurrentFinanceMonth(supabase);
  const months = await loadFinanceMonths(supabase);
  const monthStart = resolveFinanceMonthStart(months, requestedMonth);
  const [summary, movementsResult, accounts, categories, debts] =
    await Promise.all([
      getFinanceSummary(supabase, monthStart),
      supabase
        .from("finance_movements")
        .select(MOVEMENT_SELECT)
        .eq("month_start", monthStart)
        .order("occurred_on", { ascending: false })
        .order("created_at", { ascending: false }),
      loadAccountRows(supabase),
      loadCategoryRows(supabase),
      loadDebtRows(supabase),
    ]);
  if (movementsResult.error) {
    throwLoadError();
  }
  const movements = ((movementsResult.data ?? []) as FinanceMovementRow[])
    .map(normalizeMovementRow)
    .sort(
      (a, b) =>
        b.occurred_on.localeCompare(a.occurred_on) ||
        (b.created_at ?? "").localeCompare(a.created_at ?? "") ||
        b.id.localeCompare(a.id),
    );
  return {
    months: toFinanceMonthOptions(months),
    monthStart,
    monthLabel: formatMonthLabel(monthStart),
    status: summary.status,
    summary,
    movements,
    accounts,
    categories,
    debts,
  };
}

/** Catálogo de categorías con bloqueo de archivo por uso en el mes abierto. */
export async function getCategoriesData(
  supabase: SupabaseServerClient,
  monthStart: string,
): Promise<FinanceCategoriesData> {
  const month = await loadMonthRow(supabase, monthStart);
  const [categories, openMonthResult] = await Promise.all([
    loadCategoryRows(supabase),
    supabase
      .from("finance_months")
      .select("month_start, status")
      .eq("status", "abierto")
      .maybeSingle(),
  ]);
  if (openMonthResult.error) {
    throwLoadError();
  }
  const openMonth = openMonthResult.data as {
    month_start: string;
    status: FinanceMonthStatus;
  } | null;

  const inUseIds = new Set<string>();
  if (openMonth) {
    const [budgetsResult, movementsResult] = await Promise.all([
      supabase
        .from("finance_month_budgets")
        .select("category_id, base_amount, adjustment")
        .eq("month_start", openMonth.month_start),
      supabase
        .from("finance_movements")
        .select("category_id")
        .eq("month_start", openMonth.month_start)
        .is("voided_at", null)
        .not("category_id", "is", null),
    ]);
    if (budgetsResult.error || movementsResult.error) {
      throwLoadError();
    }
    for (const row of (budgetsResult.data ?? []) as Array<{
      category_id: string;
      base_amount: unknown;
      adjustment: unknown;
    }>) {
      if (toNumber(row.base_amount) !== 0 || toNumber(row.adjustment) !== 0) {
        inUseIds.add(row.category_id);
      }
    }
    for (const row of (movementsResult.data ?? []) as Array<{
      category_id: string | null;
    }>) {
      if (row.category_id) {
        inUseIds.add(row.category_id);
      }
    }
  }

  return {
    monthStart: month.month_start,
    monthLabel: formatMonthLabel(month.month_start),
    status: month.status,
    openMonthStart: openMonth?.month_start ?? null,
    openMonthStatus: openMonth?.status ?? null,
    categories,
    inUseCategoryIds: [...inUseIds],
  };
}

/** Datos de la pantalla de presupuesto mensual. */
export async function getBudgetData(
  supabase: SupabaseServerClient,
  monthStart: string,
): Promise<FinanceBudgetData> {
  const month = await loadMonthRow(supabase, monthStart);
  const categories = await loadCategoryRows(supabase);
  const expenseCategories = categories.filter(
    (category) => isExpenseCategory(category) && category.archived_at === null,
  );
  const previousMonthStart = getPreviousMonthStart(monthStart);

  if (month.status === "cerrado") {
    const [closure, closureLines, previousResult] = await Promise.all([
      loadClosureRow(supabase, monthStart),
      loadClosureLines(supabase, monthStart),
      supabase
        .from("finance_months")
        .select("month_start")
        .eq("month_start", previousMonthStart)
        .maybeSingle(),
    ]);
    if (previousResult.error) {
      throwLoadError();
    }
    if (!closure) {
      throw new Error("No se encontró el cierre del mes seleccionado.");
    }
    return {
      monthStart,
      monthLabel: formatMonthLabel(monthStart),
      status: month.status,
      lines: closureLinesToBudgetLines(closureLines),
      budgets: [],
      previousBudgets: [],
      categories,
      expenseCategories,
      movements: [],
      hasPreviousMonth: Boolean(previousResult.data),
      closure,
      closureLines,
    };
  }

  const [
    budgetsResult,
    previousBudgetsResult,
    movementsResult,
    previousResult,
  ] = await Promise.all([
    supabase
      .from("finance_month_budgets")
      .select(BUDGET_SELECT)
      .eq("month_start", monthStart),
    supabase
      .from("finance_month_budgets")
      .select(BUDGET_SELECT)
      .eq("month_start", previousMonthStart),
    supabase
      .from("finance_movements")
      .select(MOVEMENT_SELECT)
      .eq("month_start", monthStart),
    supabase
      .from("finance_months")
      .select("month_start")
      .eq("month_start", previousMonthStart)
      .maybeSingle(),
  ]);
  if (
    budgetsResult.error ||
    previousBudgetsResult.error ||
    movementsResult.error ||
    previousResult.error
  ) {
    throwLoadError();
  }
  const budgets = ((budgetsResult.data ?? []) as FinanceMonthBudgetRow[]).map(
    normalizeBudgetRow,
  );
  const previousBudgets = (
    (previousBudgetsResult.data ?? []) as FinanceMonthBudgetRow[]
  ).map(normalizeBudgetRow);
  const movements = ((movementsResult.data ?? []) as FinanceMovementRow[]).map(
    normalizeMovementRow,
  );
  return {
    monthStart,
    monthLabel: formatMonthLabel(monthStart),
    status: month.status,
    lines: buildBudgetLines(categories, budgets, movements, monthStart, {
      includeActiveZero: true,
    }),
    budgets,
    previousBudgets,
    categories,
    expenseCategories,
    movements,
    hasPreviousMonth: Boolean(previousResult.data),
    closure: null,
    closureLines: [],
  };
}

/** Lista mensual de movimientos con catálogos para filtros y tarjetas. */
export async function getMovementsData(
  supabase: SupabaseServerClient,
  monthStart: string,
): Promise<FinanceMovementListData> {
  const month = await loadMonthRow(supabase, monthStart);
  const [movementsResult, accounts, categories, debts, summary] =
    await Promise.all([
      supabase
        .from("finance_movements")
        .select(MOVEMENT_SELECT)
        .eq("month_start", monthStart)
        .order("occurred_on", { ascending: false })
        .order("created_at", { ascending: false }),
      loadAccountRows(supabase),
      loadCategoryRows(supabase),
      loadDebtRows(supabase),
      getFinanceSummary(supabase, monthStart),
    ]);
  if (movementsResult.error) {
    throwLoadError();
  }
  const movements = ((movementsResult.data ?? []) as FinanceMovementRow[]).map(
    normalizeMovementRow,
  );
  movements.sort(
    (a, b) =>
      b.occurred_on.localeCompare(a.occurred_on) ||
      (b.created_at ?? "").localeCompare(a.created_at ?? "") ||
      b.id.localeCompare(a.id),
  );
  return {
    monthStart: month.month_start,
    monthLabel: formatMonthLabel(month.month_start),
    status: month.status,
    isOpen: month.status === "abierto",
    movements,
    accounts,
    categories,
    debts,
    summary,
  };
}

/** Catálogos y saldos necesarios para crear o editar un movimiento. */
export async function getMovementFormData(
  supabase: SupabaseServerClient,
  monthStart: string,
): Promise<FinanceMovementFormData> {
  const [month, categories, accounts, debts, movements, months] =
    await Promise.all([
      loadMonthRow(supabase, monthStart),
      loadCategoryRows(supabase),
      loadAccountRows(supabase),
      loadDebtRows(supabase),
      loadAllMovementRows(supabase),
      loadFinanceMonths(supabase),
    ]);

  const accountViews = buildAccountBalanceViews(accounts, movements).sort(
    (a, b) => {
      const aArchived = a.account.archived_at !== null ? 1 : 0;
      const bArchived = b.account.archived_at !== null ? 1 : 0;
      if (aArchived !== bArchived) {
        return aArchived - bArchived;
      }
      return a.account.name.localeCompare(b.account.name, "es-CO", {
        sensitivity: "base",
      });
    },
  );
  const debtViews = buildDebtBalanceViews(debts, movements).sort((a, b) => {
    if (a.isPaidOff !== b.isPaidOff) {
      return a.isPaidOff ? 1 : -1;
    }
    return a.debt.name.localeCompare(b.debt.name, "es-CO", {
      sensitivity: "base",
    });
  });
  const closedMonths = toFinanceMonthOptions(
    months.filter(
      (item) =>
        item.status === "cerrado" && item.month_start < month.month_start,
    ),
  );

  return {
    monthStart: month.month_start,
    monthLabel: formatMonthLabel(month.month_start),
    status: month.status,
    isOpen: month.status === "abierto",
    accounts: accountViews,
    categories,
    debts: debtViews,
    closedMonths,
    accountRows: accounts,
    debtRows: debts,
    movementRows: movements,
  };
}

export async function getMovementById(
  supabase: SupabaseServerClient,
  movementId: string,
): Promise<FinanceMovementRow | null> {
  const { data, error } = await supabase
    .from("finance_movements")
    .select(MOVEMENT_SELECT)
    .eq("id", movementId)
    .maybeSingle();
  if (error) {
    throwLoadError();
  }
  return data ? normalizeMovementRow(data as FinanceMovementRow) : null;
}

/** Cuentas y ahorros con saldo actual, incluidas las archivadas. */
export async function getAccountsData(
  supabase: SupabaseServerClient,
): Promise<FinanceAccountsData> {
  const [accounts, movements, openMonthResult] = await Promise.all([
    loadAccountRows(supabase),
    loadAllMovementRows(supabase),
    supabase
      .from("finance_months")
      .select("month_start")
      .eq("status", "abierto")
      .maybeSingle(),
  ]);
  if (openMonthResult.error) {
    throwLoadError();
  }
  const views = buildAccountBalanceViews(accounts, movements).sort((a, b) => {
    const aArchived = a.account.archived_at !== null ? 1 : 0;
    const bArchived = b.account.archived_at !== null ? 1 : 0;
    if (aArchived !== bArchived) {
      return aArchived - bArchived;
    }
    return a.account.name.localeCompare(b.account.name, "es-CO", {
      sensitivity: "base",
    });
  });
  return {
    openMonthStart:
      (openMonthResult.data as { month_start: string } | null)?.month_start ?? null,
    accounts: views,
    movements,
  };
}

/** Deudas con saldo pendiente e historial completo de abonos (incluye anulados). */
export async function getDebtsData(
  supabase: SupabaseServerClient,
): Promise<FinanceDebtsData> {
  const [debts, movements, accounts] = await Promise.all([
    loadDebtRows(supabase),
    loadAllMovementRows(supabase),
    loadAccountRows(supabase),
  ]);
  const views = buildDebtBalanceViews(debts, movements)
    .map((view) => ({
      ...view,
      history: buildDebtPaymentHistory(view.debt.id, movements, accounts),
    }))
    .sort((a, b) => {
      if (a.isPaidOff !== b.isPaidOff) {
        return a.isPaidOff ? 1 : -1;
      }
      return a.debt.name.localeCompare(b.debt.name, "es-CO", {
        sensitivity: "base",
      });
    });
  return {
    debts: views,
    debtRows: debts,
    accountRows: accounts,
    movementRows: movements,
  };
}

/** Datos del cierre: vista previa para mes abierto o resumen congelado cerrado. */
export async function getClosingData(
  supabase: SupabaseServerClient,
  monthStart: string,
): Promise<FinanceClosingData> {
  const month = await loadMonthRow(supabase, monthStart);
  const todayIso = getBogotaTodayIso();
  const nextMonthStart = getNextMonthStart(monthStart);

  if (month.status === "cerrado") {
    const [closure, closureLines] = await Promise.all([
      loadClosureRow(supabase, monthStart),
      loadClosureLines(supabase, monthStart),
    ]);
    if (!closure) {
      throw new Error("No se encontró el cierre del mes seleccionado.");
    }
    return {
      monthStart,
      monthLabel: formatMonthLabel(monthStart),
      status: month.status,
      isClosed: true,
      closure,
      closureLines,
      preview: null,
      summary: buildClosedSummary(monthStart, closure, closureLines),
      nextMonthStart,
      todayIso,
    };
  }

  const [
    categories,
    budgetsResult,
    allMovements,
    accounts,
    debts,
    closures,
  ] = await Promise.all([
    loadCategoryRows(supabase),
    supabase
      .from("finance_month_budgets")
      .select(BUDGET_SELECT)
      .eq("month_start", monthStart),
    loadAllMovementRows(supabase),
    loadAccountRows(supabase),
    loadDebtRows(supabase),
    loadAllClosureRows(supabase),
  ]);
  if (budgetsResult.error) {
    throwLoadError();
  }
  const budgets = ((budgetsResult.data ?? []) as FinanceMonthBudgetRow[]).map(
    normalizeBudgetRow,
  );
  const monthMovements = allMovements.filter(
    (movement) => movement.month_start === monthStart,
  );
  const priorSavings = closures.reduce(
    (total, closure) => total + closure.surplus_total,
    0,
  );
  const preview: ClosurePreview = buildClosurePreview({
    monthStart,
    categories,
    budgets,
    movements: allMovements,
    accounts,
    debts,
    priorSavings,
  });
  const summary = buildOpenSummary({
    monthStart,
    categories,
    budgets,
    monthMovements,
    allMovements,
    accounts,
    debts,
    closures,
  });
  return {
    monthStart,
    monthLabel: formatMonthLabel(monthStart),
    status: month.status,
    isClosed: false,
    closure: null,
    closureLines: [],
    preview,
    summary,
    nextMonthStart,
    todayIso,
  };
}

/** Datos del reporte del mes e historial de cierres. */
export async function getReportsData(
  supabase: SupabaseServerClient,
  monthStart: string,
): Promise<FinanceReportsData> {
  const month = await loadMonthRow(supabase, monthStart);
  const [summary, accounts, debts, movements, closures] =
    await Promise.all([
      getFinanceSummary(supabase, monthStart),
      loadAccountRows(supabase),
      loadDebtRows(supabase),
      loadAllMovementRows(supabase),
      loadAllClosureRows(supabase),
    ]);

  let categoriesReport: FinanceReportCategory[];
  if (month.status === "cerrado") {
    const closureLines = await loadClosureLines(supabase, monthStart);
    categoriesReport = closureLines.map((line) => ({
      name: line.category_name,
      available: line.budget_available,
      spent: line.spent,
      surplus: line.surplus,
      excess: line.excess,
    }));
  } else {
    categoriesReport = summary.budgetLines.map((line) => ({
      name: line.categoryName,
      available: line.available,
      spent: line.spent,
    }));
  }

  const accountsReport = buildAccountBalanceViews(accounts, movements).map(
    (view) => ({
      name: view.account.name,
      kindLabel: FINANCE_ACCOUNT_KIND_LABELS[view.account.kind],
      balance: view.balance,
      archived: view.account.archived_at !== null,
    }),
  );
  const debtsReport: FinanceReportDebt[] = buildDebtBalanceViews(
    debts,
    movements,
  ).map((view) => ({
    name: view.debt.name,
    initialAmount: view.debt.initial_amount,
    remaining: view.remaining,
    installmentAmount: view.debt.installment_amount,
    dueDate: view.debt.due_date,
    statusLabel:
      FINANCE_DEBT_STATUS_LABELS[view.isPaidOff ? "saldada" : "pendiente"],
  }));

  const history = closures.map((closure) => ({
    monthLabel: formatMonthLabel(closure.month_start),
    closedOnLabel: formatDateLong(closure.closed_on),
    incomeTotal: closure.income_total,
    expenseTotal: closure.expense_total,
    surplusTotal: closure.surplus_total,
    netWorth: closure.net_worth,
    closedByName: closure.closed_by_name,
  }));

  const report: FinanceReportData = {
    monthLabel: formatMonthLabel(monthStart),
    monthStatusLabel: FINANCE_MONTH_STATUS_LABELS[month.status],
    summary: {
      incomeTotal: summary.incomeTotal,
      expenseTotal: summary.expenseTotal,
      availableTotal: summary.availableTotal,
      availableBalance: summary.availableBalance,
      savingsAccumulated: summary.savingsAccumulated,
      netWorth: summary.netWorth,
    },
    categories: categoriesReport,
    accounts: accountsReport,
    debts: debtsReport,
    history,
  };

  return {
    monthStart,
    monthLabel: formatMonthLabel(monthStart),
    status: month.status,
    summary,
    report,
    history: closures,
  };
}

/** Tarjeta de Hoy: saldo disponible del mes abierto, tras asegurar el mes actual. */
export async function getTodayFinanceSummary(
  supabase: SupabaseServerClient,
): Promise<TodayFinanceSummary> {
  await ensureCurrentFinanceMonth(supabase);
  const months = await loadFinanceMonths(supabase);
  const openMonth = months.find((month) => month.status === "abierto");
  const monthStart = openMonth?.month_start ?? months[0]?.month_start;
  if (!monthStart) {
    return {
      monthStart: getBogotaCurrentMonthStart(),
      monthLabel: formatMonthLabel(getBogotaCurrentMonthStart()),
      status: "abierto",
      incomeTotal: 0,
      expenseTotal: 0,
      availableTotal: 0,
      availableBalance: 0,
      budgetAlertCount: 0,
      budgetCriticalCount: 0,
    };
  }
  const summary = await getFinanceSummary(supabase, monthStart);
  const alertLines = summary.budgetLines.filter(
    (line) =>
      line.alertState === "alerta_80" ||
      line.alertState === "alerta_100" ||
      line.alertState === "excedido",
  );
  return {
    monthStart,
    monthLabel: formatMonthLabel(monthStart),
    status: summary.status,
    incomeTotal: summary.incomeTotal,
    expenseTotal: summary.expenseTotal,
    availableTotal: summary.availableTotal,
    availableBalance: summary.availableBalance,
    budgetAlertCount: alertLines.length,
    budgetCriticalCount: alertLines.filter(
      (line) => line.alertState !== "alerta_80",
    ).length,
  };
}
