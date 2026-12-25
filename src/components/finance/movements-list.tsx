"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRightLeft,
  CircleAlert,
  CircleCheck,
  CircleSlash,
  HandCoins,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  TrendingDown,
  TrendingUp,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  FINANCE_MOVEMENT_KINDS,
  FINANCE_MOVEMENT_KIND_LABELS,
  getMovementStatusLabel,
} from "@/lib/finance/catalog";
import { formatDateLong, formatMonthLabel, getMonthKeyFromStart } from "@/lib/finance/dates";
import {
  INITIAL_FINANCE_ACTION_STATE,
  type FinanceActionState,
} from "@/lib/finance/errors";
import { formatCop } from "@/lib/finance/money";
import { applyPendingOperations } from "@/lib/finance/offline-logic";
import type {
  FinanceMovementKind,
  FinanceMovementListData,
  FinanceMovementRow,
} from "@/lib/finance/types";

import {
  financeDialogClassName,
  financeInputClassName,
  financeLabelClassName,
  financeSelectClassName,
} from "./form-styles";
import { useFinanceOffline } from "./finance-offline-provider";

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function MovementKindIcon({ kind }: { kind: FinanceMovementKind }) {
  switch (kind) {
    case "ingreso":
      return <TrendingUp className="size-4" aria-hidden="true" />;
    case "gasto":
      return <TrendingDown className="size-4" aria-hidden="true" />;
    case "transferencia":
      return <ArrowRightLeft className="size-4" aria-hidden="true" />;
    case "pago_deuda":
      return <HandCoins className="size-4" aria-hidden="true" />;
  }
}

function MovementStatusBadge({ movement }: { movement: FinanceMovementRow }) {
  const label = getMovementStatusLabel(movement);
  const isVoided = movement.voided_at !== null;
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 ${
        movement.pending
          ? "bg-finance-pending text-finance-pending-fg"
          : isVoided
            ? "bg-finance-voided text-finance-voided-fg"
            : "bg-surface text-on-surface-variant"
      }`}
    >
      <span className="text-label">{label}</span>
    </span>
  );
}

function VoidMovementDialog({
  movementId,
  description,
}: {
  movementId: string;
  description: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Anular movimiento ${description}`}
        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-outline bg-surface px-3.5 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <CircleSlash className="size-4 shrink-0" aria-hidden="true" />
        <span className="text-label">Anular</span>
      </button>

      {open ? (
        <VoidMovementDialogContent
          movementId={movementId}
          description={description}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function VoidMovementDialogContent({
  movementId,
  description,
  onClose,
}: {
  movementId: string;
  description: string;
  onClose: () => void;
}) {
  const { submit } = useFinanceOffline();
  const [state, formAction, isPending] = useActionState<
    FinanceActionState,
    FormData
  >(
    async (_previous, formData) =>
      submit("void_movement", {
        movementId: formData.get("movementId"),
      }),
    INITIAL_FINANCE_ACTION_STATE,
  );
  const completed =
    state.status === "success" || state.status === "queued";
  const titleId = `anular-movimiento-${movementId}`;
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      className={financeDialogClassName}
    >
      {completed ? (
        <div role="status" aria-live="polite" className="flex flex-col gap-4 p-5">
          <div className="flex items-start gap-3">
            <CircleCheck
              className="mt-0.5 size-5 shrink-0 text-on-surface"
              aria-hidden="true"
            />
            <div className="flex flex-col gap-1">
              <h2
                id={titleId}
                className="font-heading text-heading-sm text-balance text-on-surface"
              >
                Movimiento anulado
              </h2>
              <p className="text-label text-pretty text-on-surface-variant">
                {state.message}
              </p>
            </div>
          </div>
          <Button type="button" onClick={onClose} className="h-11 w-full">
            <span className="text-body-md">Listo</span>
          </Button>
        </div>
      ) : (
        <form
          action={formAction}
          noValidate
          aria-busy={isPending}
          className="flex flex-col gap-4 p-5"
        >
          <header className="flex flex-col gap-1">
            <h2
              id={titleId}
              className="font-heading text-heading-sm text-balance text-on-surface"
            >
              Anular movimiento
            </h2>
            <p className="text-label text-pretty text-on-surface-variant">
              ¿Anular «{description}»? El movimiento se conserva marcado como
              Anulado en el historial y deja de contar en los cálculos. Esta
              acción no se puede deshacer.
            </p>
          </header>

          {state.status === "error" && state.message ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-outline bg-surface-fog px-4 py-3 text-label text-destructive"
            >
              <CircleAlert
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <p className="text-pretty">{state.message}</p>
            </div>
          ) : null}

          <input type="hidden" name="movementId" value={movementId} />

          <div className="flex flex-col gap-2">
            <Button
              type="submit"
              disabled={isPending}
              className="h-12 w-full bg-finance-rejected text-finance-rejected-fg hover:opacity-90"
            >
              {isPending ? (
                <LoaderCircle
                  className="size-5 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <CircleSlash className="size-4 shrink-0" aria-hidden="true" />
              )}
              <span className="text-body-md">
                {isPending ? "Anulando…" : "Anular movimiento"}
              </span>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isPending}
              className="h-11 w-full border-primary bg-surface text-on-surface"
            >
              <span className="text-label">Cancelar</span>
            </Button>
          </div>
        </form>
      )}
    </dialog>
  );
}

function MovementCard({
  movement,
  data,
  canEdit,
  accountsById,
  categoriesById,
  debtsById,
  monthKey,
}: {
  movement: FinanceMovementRow;
  data: FinanceMovementListData;
  canEdit: boolean;
  accountsById: Map<string, string>;
  categoriesById: Map<string, string>;
  debtsById: Map<string, string>;
  monthKey: string;
}) {
  const isVoided = movement.voided_at !== null;
  const editable =
    canEdit && data.isOpen && !isVoided && !movement.pending;
  const accountName = accountsById.get(movement.account_id) ?? "Cuenta";
  const destinationName = movement.destination_account_id
    ? accountsById.get(movement.destination_account_id) ?? "Cuenta destino"
    : null;
  const categoryName = movement.category_id
    ? categoriesById.get(movement.category_id) ?? "Categoría"
    : null;
  const debtName = movement.debt_id
    ? debtsById.get(movement.debt_id) ?? "Deuda"
    : null;

  return (
    <li
      className={`flex flex-col gap-3 rounded-xl p-4 ${
        isVoided ? "bg-finance-voided text-finance-voided-fg" : "bg-card-neutral"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span
            aria-hidden="true"
            className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-on-surface"
          >
            <MovementKindIcon kind={movement.kind} />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <span
              className={`text-body-md break-words ${
                isVoided ? "line-through opacity-80" : "text-on-surface"
              }`}
            >
              {movement.description}
            </span>
            <span className="text-label text-on-surface-variant">
              {FINANCE_MOVEMENT_KIND_LABELS[movement.kind]} ·{" "}
              {formatDateLong(movement.occurred_on)}
            </span>
          </div>
        </div>
        <MovementStatusBadge movement={movement} />
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span
          className={`text-body-lg break-words tabular-nums ${
            isVoided ? "line-through opacity-80" : "text-on-surface"
          }`}
        >
          {formatCop(movement.amount)}
        </span>
        {movement.is_adjustment && movement.source_month ? (
          <span className="inline-flex items-center rounded-full bg-surface px-2.5 py-1 text-label text-on-surface-variant">
            <span className="text-label">
              Ajuste de {formatMonthLabel(movement.source_month)}
            </span>
          </span>
        ) : null}
      </div>

      <dl className="flex flex-col gap-1 text-label">
        <div className="flex flex-wrap gap-x-1.5">
          <dt className="text-on-surface-variant">
            {movement.kind === "transferencia"
              ? "Desde"
              : movement.kind === "ingreso"
                ? "Entra en"
                : "Sale de"}
          </dt>
          <dd className="text-on-surface">{accountName}</dd>
        </div>
        {destinationName ? (
          <div className="flex flex-wrap gap-x-1.5">
            <dt className="text-on-surface-variant">Hacia</dt>
            <dd className="text-on-surface">{destinationName}</dd>
          </div>
        ) : null}
        {categoryName ? (
          <div className="flex flex-wrap gap-x-1.5">
            <dt className="text-on-surface-variant">Categoría</dt>
            <dd className="text-on-surface">{categoryName}</dd>
          </div>
        ) : null}
        {debtName ? (
          <>
            <div className="flex flex-wrap gap-x-1.5">
              <dt className="text-on-surface-variant">Deuda</dt>
              <dd className="text-on-surface">{debtName}</dd>
            </div>
            <div className="flex flex-wrap gap-x-1.5 tabular-nums">
              <dt className="text-on-surface-variant">Capital</dt>
              <dd className="text-on-surface">
                {formatCop(movement.principal_amount ?? 0)}
              </dd>
              <dt className="text-on-surface-variant">· Interés</dt>
              <dd className="text-on-surface">
                {formatCop(movement.interest_amount ?? 0)}
              </dd>
            </div>
          </>
        ) : null}
        <div className="flex flex-wrap gap-x-1.5">
          <dt className="text-on-surface-variant">Registró</dt>
          <dd className="text-on-surface">{movement.created_by_name}</dd>
        </div>
        {isVoided && movement.voided_at ? (
          <div className="flex flex-wrap gap-x-1.5">
            <dt className="text-on-surface-variant">Anulado</dt>
            <dd className="text-on-surface">
              {formatDateLong(movement.voided_at.slice(0, 10))}
              {movement.voided_by_name ? ` por ${movement.voided_by_name}` : ""}
            </dd>
          </div>
        ) : null}
      </dl>

      {editable ? (
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/finanzas/movimientos/${movement.id}/editar?mes=${encodeURIComponent(monthKey)}`}
            prefetch={false}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-primary bg-surface px-3.5 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Pencil className="size-4 shrink-0" aria-hidden="true" />
            <span className="text-label">Editar</span>
          </Link>
          <VoidMovementDialog
            movementId={movement.id}
            description={movement.description}
          />
        </div>
      ) : null}
    </li>
  );
}

export function MovementsList({
  data: baseData,
  canEdit,
}: {
  data: FinanceMovementListData;
  canEdit: boolean;
}) {
  const { operations } = useFinanceOffline();
  const data = useMemo<FinanceMovementListData>(() => {
    const overlaid = applyPendingOperations(
      {
        openMonthStart: baseData.isOpen ? baseData.monthStart : "",
        categories: baseData.categories,
        budgets: [],
        accounts: baseData.accounts,
        debts: baseData.debts,
        movements: baseData.movements,
      },
      operations,
    );
    const movements = [...overlaid.movements].sort(
      (a, b) =>
        b.occurred_on.localeCompare(a.occurred_on) ||
        (b.created_at ?? "").localeCompare(a.created_at ?? "") ||
        b.id.localeCompare(a.id),
    );
    return {
      ...baseData,
      movements,
      accounts: overlaid.accounts,
      categories: overlaid.categories,
      debts: overlaid.debts,
    };
  }, [baseData, operations]);
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<"" | FinanceMovementKind>("");
  const [categoryFilter, setCategoryFilter] = useState("");

  const monthKey = getMonthKeyFromStart(data.monthStart);
  const accountsById = useMemo(
    () => new Map(data.accounts.map((account) => [account.id, account.name])),
    [data.accounts],
  );
  const categoriesById = useMemo(
    () => new Map(data.categories.map((category) => [category.id, category.name])),
    [data.categories],
  );
  const debtsById = useMemo(
    () => new Map(data.debts.map((debt) => [debt.id, debt.name])),
    [data.debts],
  );
  const expenseCategories = useMemo(
    () =>
      data.categories.filter(
        (category) =>
          category.is_expense && category.system_key !== "ahorro",
      ),
    [data.categories],
  );

  const normalizedSearch = normalizeText(search.trim());
  const filtered = data.movements.filter((movement) => {
    if (
      normalizedSearch.length > 0 &&
      !normalizeText(movement.description).includes(normalizedSearch)
    ) {
      return false;
    }
    if (kindFilter && movement.kind !== kindFilter) {
      return false;
    }
    if (categoryFilter && movement.category_id !== categoryFilter) {
      return false;
    }
    return true;
  });

  const hasActiveFilters =
    normalizedSearch.length > 0 || kindFilter !== "" || categoryFilter !== "";

  return (
    <section aria-labelledby="movimientos-titulo" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2
            id="movimientos-titulo"
            className="font-heading text-heading-sm text-on-surface"
          >
            Movimientos del mes
          </h2>
          <p className="text-label text-pretty text-on-surface-variant">
            {formatMonthLabel(data.monthStart)} · {data.movements.length}{" "}
            {data.movements.length === 1 ? "movimiento" : "movimientos"}
          </p>
        </div>
        {canEdit && data.isOpen ? (
          <Link
            href={`/finanzas/movimientos/nuevo?mes=${encodeURIComponent(monthKey)}`}
            prefetch={false}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full border border-primary bg-primary px-4 text-label text-on-primary transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Plus className="size-4 shrink-0" aria-hidden="true" />
            <span className="text-label">Nuevo movimiento</span>
          </Link>
        ) : null}
      </div>

      {!data.isOpen ? (
        <div className="flex items-start gap-2 rounded-md bg-card-neutral px-4 py-3">
          <CircleAlert
            className="mt-0.5 size-4 shrink-0 text-on-surface-variant"
            aria-hidden="true"
          />
          <p className="text-label text-pretty text-on-surface-variant">
            Mes cerrado: los movimientos de este mes son solo lectura y no se
            pueden editar ni anular.
          </p>
        </div>
      ) : !canEdit ? (
        <div className="flex items-start gap-2 rounded-md bg-card-neutral px-4 py-3">
          <CircleAlert
            className="mt-0.5 size-4 shrink-0 text-on-surface-variant"
            aria-hidden="true"
          />
          <p className="text-label text-pretty text-on-surface-variant">
            Solo lectura: puedes consultar los movimientos, pero necesitas
            nivel Editor o ser administrador para registrarlos o anularlos.
          </p>
        </div>
      ) : null}

      <div className="flex flex-col gap-3 rounded-xl bg-card-neutral p-4">
        <div className="flex flex-col gap-2">
          <label htmlFor="movimientos-buscar" className={financeLabelClassName}>
            Buscar por descripción
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-on-surface-variant"
              aria-hidden="true"
            />
            <input
              id="movimientos-buscar"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Ej. mercado, arriendo, pago tarjeta"
              className={`${financeInputClassName} pl-10`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <label htmlFor="movimientos-tipo" className={financeLabelClassName}>
              Tipo
            </label>
            <select
              id="movimientos-tipo"
              value={kindFilter}
              onChange={(event) =>
                setKindFilter(event.target.value as "" | FinanceMovementKind)
              }
              className={financeSelectClassName}
            >
              <option value="">Todos los tipos</option>
              {FINANCE_MOVEMENT_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {FINANCE_MOVEMENT_KIND_LABELS[kind]}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <label
              htmlFor="movimientos-categoria"
              className={financeLabelClassName}
            >
              Categoría
            </label>
            <select
              id="movimientos-categoria"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              className={financeSelectClassName}
            >
              <option value="">Todas las categorías</option>
              {expenseCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                  {category.archived_at ? " (archivada)" : ""}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col gap-3 rounded-xl bg-card-neutral p-5">
          <p className="text-body-md text-pretty text-on-surface">
            {data.movements.length === 0
              ? "Aún no hay movimientos registrados en este mes."
              : "Ningún movimiento coincide con la búsqueda o los filtros."}
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setKindFilter("");
                setCategoryFilter("");
              }}
              className="inline-flex min-h-11 w-fit items-center rounded-full bg-surface px-4 text-label text-on-surface transition-colors hover:bg-surface-fog focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span className="text-label">Limpiar filtros</span>
            </button>
          ) : canEdit && data.isOpen ? (
            <Link
              href={`/finanzas/movimientos/nuevo?mes=${encodeURIComponent(monthKey)}`}
              prefetch={false}
              className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-full bg-surface px-4 text-label text-on-surface transition-colors hover:bg-surface-fog focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Plus className="size-4 shrink-0" aria-hidden="true" />
              <span className="text-label">Registrar movimiento</span>
            </Link>
          ) : null}
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {filtered.map((movement) => (
            <MovementCard
              key={movement.id}
              movement={movement}
              data={data}
              canEdit={canEdit}
              accountsById={accountsById}
              categoriesById={categoriesById}
              debtsById={debtsById}
              monthKey={monthKey}
            />
          ))}
        </ul>
      )}

      <p className="text-label text-pretty text-on-surface-variant">
        Los movimientos anulados se conservan en el historial, pero no suman ni
        restan en los cálculos del mes, las cuentas ni las deudas.
      </p>
    </section>
  );
}
