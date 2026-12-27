/**
 * Tipos de datos y vistas del módulo Finanzas.
 * Los montos viajan como enteros COP (bigint en Postgres, number seguro en TS).
 */

import type { DebtPaymentHistoryItem } from "./balances.ts";

export type FinanceMonthStatus = "abierto" | "cerrado";
export type FinanceAccountKind = "cuenta" | "ahorro";
export type FinanceMovementKind =
  | "ingreso"
  | "gasto"
  | "transferencia"
  | "pago_deuda";
export type FinanceSystemKey = "imprevistos" | "ahorro";

export interface FinanceOfflineMeta {
  pending?: boolean;
  pendingMutationId?: string | null;
}

export interface FinanceCategoryRow extends FinanceOfflineMeta {
  id: string;
  name: string;
  is_expense: boolean;
  system_key: FinanceSystemKey | null;
  archived_at: string | null;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface FinanceMonthRow {
  month_start: string;
  status: FinanceMonthStatus;
  closed_on: string | null;
  closed_by?: string | null;
  closed_by_name?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface FinanceMonthBudgetRow extends FinanceOfflineMeta {
  month_start: string;
  category_id: string;
  base_amount: number;
  adjustment: number;
  created_at?: string;
  updated_at?: string;
}

export interface FinanceMonthClosureRow {
  month_start: string;
  closed_on: string;
  closed_by?: string | null;
  closed_by_name: string;
  income_total: number;
  expense_total: number;
  available_total: number;
  surplus_total: number;
  savings_accumulated: number;
  net_worth: number;
  created_at?: string;
}

export interface FinanceMonthClosureLineRow {
  month_start: string;
  category_id: string;
  category_name: string;
  budget_available: number;
  spent: number;
  surplus: number;
  excess: number;
  next_adjustment: number;
  created_at?: string;
}

export interface FinanceAccountRow extends FinanceOfflineMeta {
  id: string;
  name: string;
  kind: FinanceAccountKind;
  initial_balance: number;
  archived_at: string | null;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface FinanceDebtRow extends FinanceOfflineMeta {
  id: string;
  name: string;
  initial_amount: number;
  installment_amount: number | null;
  due_date: string | null;
  notes: string | null;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface FinanceMovementRow extends FinanceOfflineMeta {
  id: string;
  month_start: string;
  occurred_on: string;
  kind: FinanceMovementKind;
  amount: number;
  description: string;
  account_id: string;
  destination_account_id: string | null;
  category_id: string | null;
  debt_id: string | null;
  principal_amount: number | null;
  interest_amount: number | null;
  is_adjustment: boolean;
  source_month: string | null;
  created_by?: string | null;
  created_by_name: string;
  created_at?: string;
  updated_at?: string;
  voided_at: string | null;
  voided_by?: string | null;
  voided_by_name: string | null;
}

export type BudgetAlertState =
  | "normal"
  | "alerta_80"
  | "alerta_100"
  | "excedido"
  | "sin_presupuesto";

export interface BudgetLineView {
  categoryId: string;
  categoryName: string;
  isReserved: boolean;
  isArchived: boolean;
  baseAmount: number;
  adjustment: number;
  available: number;
  spent: number;
  remaining: number;
  usagePercent: number | null;
  alertState: BudgetAlertState;
  alertLabel: string;
}

export interface FinanceMonthSummary {
  monthStart: string;
  status: FinanceMonthStatus;
  incomeTotal: number;
  expenseTotal: number;
  availableTotal: number;
  availableBalance: number;
  savingsAccumulated: number;
  netWorth: number;
  budgetLines: BudgetLineView[];
}

export interface AccountBalanceView {
  account: FinanceAccountRow;
  balance: number;
  isNegative: boolean;
}

export interface DebtBalanceView {
  debt: FinanceDebtRow;
  paid: number;
  remaining: number;
  isPaidOff: boolean;
}

export interface ClosurePreviewLine {
  categoryId: string;
  categoryName: string;
  available: number;
  spent: number;
  surplus: number;
  excess: number;
  nextAdjustment: number;
}

export interface ClosurePreview {
  monthStart: string;
  nextMonthStart: string;
  lines: ClosurePreviewLine[];
  incomeTotal: number;
  expenseTotal: number;
  availableTotal: number;
  surplusTotal: number;
  savingsAccumulated: number;
  netWorth: number;
  nextMonthBudgets: Array<{
    categoryId: string;
    baseAmount: number;
    adjustment: number;
  }>;
}

export interface FinanceReportSummary {
  incomeTotal: number;
  expenseTotal: number;
  availableTotal: number;
  availableBalance: number;
  savingsAccumulated: number;
  netWorth: number;
}

export interface FinanceReportCategory {
  name: string;
  available: number;
  spent: number;
  surplus?: number;
  excess?: number;
}

export interface FinanceReportAccount {
  name: string;
  kindLabel: string;
  balance: number;
  archived?: boolean;
}

export interface FinanceReportDebt {
  name: string;
  initialAmount: number;
  remaining: number;
  installmentAmount: number | null;
  dueDate: string | null;
  statusLabel: string;
}

export interface FinanceReportHistoryItem {
  monthLabel: string;
  closedOnLabel: string;
  incomeTotal: number;
  expenseTotal: number;
  surplusTotal: number;
  netWorth: number;
  closedByName: string;
}

export interface FinanceReportData {
  monthLabel: string;
  monthStatusLabel: string;
  summary: FinanceReportSummary;
  categories: FinanceReportCategory[];
  accounts: FinanceReportAccount[];
  debts: FinanceReportDebt[];
  history: FinanceReportHistoryItem[];
}

export interface FinanceMonthOption {
  monthStart: string;
  monthKey: string;
  label: string;
  status: FinanceMonthStatus;
  isOpen: boolean;
  closedOn: string | null;
}

export interface FinanceOverviewData {
  months: FinanceMonthOption[];
  monthStart: string;
  monthLabel: string;
  status: FinanceMonthStatus;
  summary: FinanceMonthSummary;
  movements: FinanceMovementRow[];
  accounts: FinanceAccountRow[];
  categories: FinanceCategoryRow[];
  debts: FinanceDebtRow[];
}

export interface FinanceCategoriesData {
  monthStart: string;
  monthLabel: string;
  status: FinanceMonthStatus;
  openMonthStart: string | null;
  openMonthStatus: FinanceMonthStatus | null;
  categories: FinanceCategoryRow[];
  inUseCategoryIds: string[];
}

export interface FinanceBudgetData {
  monthStart: string;
  monthLabel: string;
  status: FinanceMonthStatus;
  lines: BudgetLineView[];
  budgets: FinanceMonthBudgetRow[];
  previousBudgets: FinanceMonthBudgetRow[];
  categories: FinanceCategoryRow[];
  expenseCategories: FinanceCategoryRow[];
  movements: FinanceMovementRow[];
  hasPreviousMonth: boolean;
  closure: FinanceMonthClosureRow | null;
  closureLines: FinanceMonthClosureLineRow[];
}

export interface FinanceMovementFormData {
  monthStart: string;
  monthLabel: string;
  status: FinanceMonthStatus;
  isOpen: boolean;
  accounts: AccountBalanceView[];
  categories: FinanceCategoryRow[];
  debts: DebtBalanceView[];
  closedMonths: FinanceMonthOption[];
  accountRows: FinanceAccountRow[];
  debtRows: FinanceDebtRow[];
  movementRows: FinanceMovementRow[];
}

export interface FinanceMovementListData {
  monthStart: string;
  monthLabel: string;
  status: FinanceMonthStatus;
  isOpen: boolean;
  movements: FinanceMovementRow[];
  accounts: FinanceAccountRow[];
  categories: FinanceCategoryRow[];
  debts: FinanceDebtRow[];
  summary: FinanceMonthSummary;
}

export interface FinanceAccountsData {
  openMonthStart: string | null;
  accounts: AccountBalanceView[];
  movements: FinanceMovementRow[];
}

export type FinanceDebtWithHistory = DebtBalanceView & {
  history: DebtPaymentHistoryItem[];
};

export interface FinanceDebtsData {
  debts: FinanceDebtWithHistory[];
  debtRows: FinanceDebtRow[];
  accountRows: FinanceAccountRow[];
  movementRows: FinanceMovementRow[];
}

export interface FinanceClosingData {
  monthStart: string;
  monthLabel: string;
  status: FinanceMonthStatus;
  isClosed: boolean;
  closure: FinanceMonthClosureRow | null;
  closureLines: FinanceMonthClosureLineRow[];
  preview: ClosurePreview | null;
  summary: FinanceMonthSummary;
  nextMonthStart: string;
  todayIso: string;
}

export interface FinanceReportsData {
  monthStart: string;
  monthLabel: string;
  status: FinanceMonthStatus;
  summary: FinanceMonthSummary;
  report: FinanceReportData;
  history: FinanceMonthClosureRow[];
}

export interface TodayFinanceSummary {
  monthStart: string;
  monthLabel: string;
  status: FinanceMonthStatus;
  incomeTotal: number;
  expenseTotal: number;
  availableTotal: number;
  availableBalance: number;
  budgetAlertCount: number;
  budgetCriticalCount: number;
}
