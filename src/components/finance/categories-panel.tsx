"use client";

import { useMemo } from "react";
import { Lock, ShieldCheck } from "lucide-react";

import {
  RESERVED_CATEGORY_NAMES,
  canArchiveCategory,
  canEditCategory,
  isReservedCategory,
} from "@/lib/finance/catalog";
import { formatMonthLabel } from "@/lib/finance/dates";
import { applyPendingToCategories } from "@/lib/finance/offline-logic";
import type { FinanceCategoriesData } from "@/lib/finance/types";

import {
  ArchiveCategoryDialog,
  CategoryFormDialog,
} from "./category-form-dialog";
import { useFinanceOffline } from "./finance-offline-provider";
import { PendingSyncBadge } from "./pending-badge";

function ReservedHint({ systemKey }: { systemKey: string | null }) {
  if (systemKey === "ahorro") {
    return (
      <span className="text-label text-pretty text-on-surface-variant">
        Reservada para sobrantes de cierres. No se presupuesta ni se gasta y no
        se puede renombrar ni archivar.
      </span>
    );
  }
  if (systemKey === "imprevistos") {
    return (
      <span className="text-label text-pretty text-on-surface-variant">
        Categoría de gasto reservada para imprevistos. No se puede renombrar ni
        archivar.
      </span>
    );
  }
  return null;
}

export function CategoriesPanel({
  data,
  canEdit,
}: {
  data: FinanceCategoriesData;
  canEdit: boolean;
}) {
  const { operations } = useFinanceOffline();
  const categories = useMemo(
    () => applyPendingToCategories(data.categories, operations),
    [data.categories, operations],
  );
  const inUse = new Set(data.inUseCategoryIds);
  const openMonthLabel = data.openMonthStart
    ? formatMonthLabel(data.openMonthStart)
    : null;

  return (
    <section
      aria-labelledby="categorias-titulo"
      className="flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2
            id="categorias-titulo"
            className="font-heading text-heading-sm text-on-surface"
          >
            Categorías del hogar
          </h2>
          <p className="text-label text-pretty text-on-surface-variant">
            {openMonthLabel
              ? `El bloqueo de archivo se calcula con el mes abierto: ${openMonthLabel}.`
              : "No hay un mes abierto; el archivo no está bloqueado por uso."}
          </p>
        </div>
        {canEdit ? <CategoryFormDialog mode="create" /> : null}
      </div>

      {!canEdit ? (
        <div className="flex items-start gap-2 rounded-md bg-card-neutral px-4 py-3">
          <Lock
            className="mt-0.5 size-4 shrink-0 text-on-surface-variant"
            aria-hidden="true"
          />
          <p className="text-label text-pretty text-on-surface-variant">
            Solo lectura: puedes consultar el catálogo, pero necesitas nivel
            Editor o ser administrador para modificarlo.
          </p>
        </div>
      ) : null}

      <ul className="flex flex-col gap-3">
        {categories.map((category) => {
          const reserved = isReservedCategory(category);
          const archived = category.archived_at !== null;
          const lockedByUse = inUse.has(category.id);
          const editable = canEditCategory(category);
          const archivable = canArchiveCategory(category) && !lockedByUse;

          return (
            <li
              key={category.id}
              className="flex flex-col gap-3 rounded-xl bg-card-neutral p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  {reserved ? (
                    <ShieldCheck
                      className="size-4 shrink-0 text-on-surface-variant"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="text-body-md break-words text-on-surface">
                    {category.name}
                  </span>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  {reserved ? (
                    <span className="inline-flex items-center rounded-full bg-surface px-2.5 py-1 text-label text-on-surface-variant">
                      <span className="text-label">Reservada</span>
                    </span>
                  ) : null}
                  {archived ? (
                    <span className="inline-flex items-center rounded-full bg-finance-voided px-2.5 py-1 text-label text-finance-voided-fg">
                      <span className="text-label">Archivada</span>
                    </span>
                  ) : null}
                  {category.pending ? <PendingSyncBadge /> : null}
                  {!reserved && !archived && lockedByUse && canEdit ? (
                    <span className="inline-flex items-center rounded-full bg-finance-pending px-2.5 py-1 text-label text-finance-pending-fg">
                      <span className="text-label">En uso en mes abierto</span>
                    </span>
                  ) : null}
                </div>
              </div>

              {reserved ? (
                <ReservedHint systemKey={category.system_key} />
              ) : archived ? (
                <span className="text-label text-pretty text-on-surface-variant">
                  Archivada: se conserva en el historial y en los cierres, pero
                  ya no se ofrece en nuevos presupuestos ni movimientos.
                </span>
              ) : lockedByUse ? (
                <span className="text-label text-pretty text-on-surface-variant">
                  Tiene presupuesto o movimientos activos en el mes abierto; no
                  se puede archivar.
                </span>
              ) : null}

              {canEdit && editable && !archived ? (
                <div className="flex flex-wrap items-center gap-2">
                  <CategoryFormDialog
                    mode="edit"
                    categoryId={category.id}
                    initialName={category.name}
                  />
                  {archivable ? (
                    <ArchiveCategoryDialog
                      categoryId={category.id}
                      categoryName={category.name}
                    />
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      <p className="text-label text-pretty text-on-surface-variant">
        Las categorías reservadas son {RESERVED_CATEGORY_NAMES.imprevistos} y{" "}
        {RESERVED_CATEGORY_NAMES.ahorro}; el sistema no permite renombrarlas ni
        archivarlas.
      </p>
    </section>
  );
}
