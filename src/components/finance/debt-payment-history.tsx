import { CircleSlash, History } from "lucide-react";

import type { DebtPaymentHistoryItem } from "@/lib/finance/balances";
import { formatDateLong } from "@/lib/finance/dates";
import { formatCop } from "@/lib/finance/money";

export function DebtPaymentHistory({
  items,
}: {
  items: readonly DebtPaymentHistoryItem[];
}) {
  if (items.length === 0) {
    return (
      <p className="text-label text-pretty text-on-surface-variant">
        Aún no hay abonos registrados para esta deuda.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {items.map((item) => {
        const isVoided = item.voidedAt !== null;
        return (
          <li
            key={item.movementId}
            className={`flex flex-col gap-1.5 rounded-md p-3 ${
              isVoided
                ? "bg-finance-voided text-finance-voided-fg"
                : "bg-card-neutral"
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span
                  className={`text-body-md break-words ${
                    isVoided ? "line-through opacity-80" : "text-on-surface"
                  }`}
                >
                  {item.description}
                </span>
                <span className="inline-flex items-center gap-1 text-label text-on-surface-variant">
                  <History className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="text-label">
                    {formatDateLong(item.occurredOn)} · {item.accountName}
                  </span>
                </span>
              </div>
              <span
                className={`shrink-0 text-body-md tabular-nums ${
                  isVoided ? "line-through opacity-80" : "text-on-surface"
                }`}
              >
                {formatCop(item.amount)}
              </span>
            </div>

            <dl className="flex flex-wrap gap-x-4 gap-y-1 text-label tabular-nums">
              <div className="flex gap-1">
                <dt className="text-on-surface-variant">Capital</dt>
                <dd className="text-on-surface">
                  {formatCop(item.principalAmount)}
                </dd>
              </div>
              <div className="flex gap-1">
                <dt className="text-on-surface-variant">Interés</dt>
                <dd className="text-on-surface">
                  {formatCop(item.interestAmount)}
                </dd>
              </div>
              <div className="flex gap-1">
                <dt className="text-on-surface-variant">Registró</dt>
                <dd className="text-on-surface">{item.createdByName}</dd>
              </div>
            </dl>

            {isVoided && item.voidedAt ? (
              <p className="inline-flex items-start gap-1.5 text-label text-on-surface-variant">
                <CircleSlash
                  className="mt-0.5 size-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  Anulado el {formatDateLong(item.voidedAt.slice(0, 10))}
                  {item.voidedByName ? ` por ${item.voidedByName}` : ""}. No
                  cuenta para el saldo pendiente.
                </span>
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
