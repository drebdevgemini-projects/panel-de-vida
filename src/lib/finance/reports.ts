/**
 * Reporte financiero en texto plano (sin librerías externas).
 */

import { formatDateLong, isValidIsoDate } from "./dates.ts";
import { formatCop } from "./money.ts";
import type { FinanceReportData } from "./types.ts";

export function formatFinanceReportFilename(monthKeyOrStart: string): string {
  const match = /^(\d{4}-\d{2})/.exec(monthKeyOrStart);
  return match ? `finanzas-${match[1]}.txt` : "finanzas.txt";
}

export function buildFinanceReportText(data: FinanceReportData): string {
  const lines: string[] = [];
  lines.push("Panel de vida familiar — Finanzas del hogar");
  lines.push(`Mes: ${data.monthLabel} (${data.monthStatusLabel})`);
  lines.push("");
  lines.push("RESUMEN");
  lines.push(`Ingresos: ${formatCop(data.summary.incomeTotal)}`);
  lines.push(`Gastos: ${formatCop(data.summary.expenseTotal)}`);
  lines.push(`Presupuesto total: ${formatCop(data.summary.availableTotal)}`);
  lines.push(`Saldo disponible: ${formatCop(data.summary.availableBalance)}`);
  lines.push(
    `Ahorro acumulado por cierres: ${formatCop(data.summary.savingsAccumulated)}`,
  );
  lines.push(`Patrimonio neto: ${formatCop(data.summary.netWorth)}`);
  lines.push("");
  lines.push("PRESUPUESTO POR CATEGORÍA");
  if (data.categories.length === 0) {
    lines.push("- Sin categorías registradas.");
  } else {
    for (const category of data.categories) {
      const parts = [
        `disponible ${formatCop(category.available)}`,
        `gastado ${formatCop(category.spent)}`,
      ];
      if (category.surplus !== undefined) {
        parts.push(`sobrante ${formatCop(category.surplus)}`);
      }
      if (category.excess !== undefined) {
        parts.push(`exceso ${formatCop(category.excess)}`);
      }
      lines.push(`- ${category.name}: ${parts.join(" | ")}`);
    }
  }
  lines.push("");
  lines.push("CUENTAS Y AHORROS");
  if (data.accounts.length === 0) {
    lines.push("- Sin cuentas registradas.");
  } else {
    for (const account of data.accounts) {
      const archived = account.archived ? " (archivada)" : "";
      lines.push(
        `- ${account.name} (${account.kindLabel}${archived}): ${formatCop(account.balance)}`,
      );
    }
  }
  lines.push("");
  lines.push("DEUDAS");
  if (data.debts.length === 0) {
    lines.push("- Sin deudas registradas.");
  } else {
    for (const debt of data.debts) {
      const parts = [
        `saldo pendiente ${formatCop(debt.remaining)}`,
        `saldo inicial ${formatCop(debt.initialAmount)}`,
      ];
      if (debt.installmentAmount !== null) {
        parts.push(`cuota ${formatCop(debt.installmentAmount)}`);
      }
      if (debt.dueDate) {
        const due = isValidIsoDate(debt.dueDate)
          ? formatDateLong(debt.dueDate)
          : debt.dueDate;
        parts.push(`vence ${due}`);
      }
      parts.push(debt.statusLabel);
      lines.push(`- ${debt.name}: ${parts.join(" | ")}`);
    }
  }
  lines.push("");
  lines.push("HISTORIAL DE MESES CERRADOS");
  if (data.history.length === 0) {
    lines.push("- Sin meses cerrados.");
  } else {
    for (const item of data.history) {
      lines.push(
        `- ${item.monthLabel}: cerrado el ${item.closedOnLabel} por ${item.closedByName} | ingresos ${formatCop(item.incomeTotal)} | gastos ${formatCop(item.expenseTotal)} | sobrantes ${formatCop(item.surplusTotal)} | patrimonio ${formatCop(item.netWorth)}`,
      );
    }
  }
  return `${lines.join("\n")}\n`;
}
