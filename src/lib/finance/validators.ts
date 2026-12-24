import { z } from "zod";

import {
  FINANCE_ACCOUNT_KINDS,
  FINANCE_MOVEMENT_KINDS,
} from "./catalog.ts";
import {
  getBogotaTodayIso,
  isIsoDateInMonth,
  isValidIsoDate,
  isValidMonthStart,
} from "./dates.ts";
import { MAX_FINANCE_AMOUNT, parseCopInput } from "./money.ts";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export function decodeJsonFormValue(value: unknown): unknown {
  if (value == null || typeof value !== "string") {
    return value;
  }
  const trimmed = value.trim();
  if (trimmed === "") {
    return value;
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    return value;
  }
}

const nameSchema = z
  .string({ error: "El nombre es obligatorio." })
  .trim()
  .min(1, { error: "El nombre es obligatorio." })
  .max(60, { error: "El nombre no puede superar 60 caracteres." });

const uuidSchema = z.uuid({ error: "El identificador no es válido." });

const optionalUuidSchema = z.preprocess(
  (value) => (value == null || value === "" ? null : value),
  uuidSchema.nullable(),
);

const monthStartSchema = z
  .string({ error: "El mes no es válido." })
  .refine(isValidMonthStart, { error: "El mes no es válido." });

const isoDateSchema = z
  .string({ error: "La fecha no es válida." })
  .refine(isValidIsoDate, { error: "La fecha no es válida." });

const optionalIsoDateSchema = z.preprocess(
  (value) => (value == null || value === "" ? null : value),
  isoDateSchema.nullable(),
);

const optionalMonthStartSchema = z.preprocess(
  (value) => (value == null || value === "" ? null : value),
  monthStartSchema.nullable(),
);

function amountSchema(options: {
  allowZero: boolean;
  emptyAsZero?: boolean;
  requiredMessage?: string;
}) {
  const messages = {
    required: options.requiredMessage ?? "Escribe un monto en pesos.",
    invalid: `Escribe un monto entero en pesos entre $ 0 y $ ${MAX_FINANCE_AMOUNT.toLocaleString("es-CO")}.`,
  };
  return z.preprocess(
    (value) => {
      if (typeof value === "string") {
        const trimmed = value.trim();
        if (trimmed === "") {
          return options.emptyAsZero ? 0 : trimmed;
        }
        const parsed = parseCopInput(trimmed);
        return parsed === null ? trimmed : parsed;
      }
      return value;
    },
    z
      .number({ error: messages.invalid })
      .int({ error: messages.invalid })
      .min(options.allowZero ? 0 : 1, {
        error: options.allowZero
          ? messages.invalid
          : options.requiredMessage ?? "El monto debe ser mayor que cero.",
      })
      .max(MAX_FINANCE_AMOUNT, { error: messages.invalid }),
  );
}

const optionalAmountSchema = (options: { error: string }) =>
  z.preprocess(
    (value) => {
      if (value == null || value === "") {
        return null;
      }
      if (typeof value === "string") {
        const trimmed = value.trim();
        const parsed = parseCopInput(trimmed);
        return parsed === null ? trimmed : parsed;
      }
      return value;
    },
    z
      .number({ error: options.error })
      .int({ error: options.error })
      .min(0, { error: options.error })
      .max(MAX_FINANCE_AMOUNT, { error: options.error })
      .nullable(),
  );

const optionalText = (max: number, message: string) =>
  z
    .preprocess(
      (value) => (value == null ? "" : value),
      z
        .string({ error: message })
        .trim()
        .max(max, { error: message }),
    )
    .transform((value) => (value.length > 0 ? value : null));

const booleanSchema = z.preprocess((value) => {
  if (
    value === true ||
    value === "true" ||
    value === "on" ||
    value === "1" ||
    value === 1
  ) {
    return true;
  }
  if (
    value === false ||
    value === "false" ||
    value === "" ||
    value == null ||
    value === "0" ||
    value === 0
  ) {
    return false;
  }
  return value;
}, z.boolean({ error: "La marca de ajuste no es válida." }));

export const financeCategoryCreateSchema = z.object({
  name: nameSchema,
});

export const financeCategoryUpdateSchema = z.object({
  categoryId: uuidSchema,
  name: nameSchema,
});

export const financeCategoryArchiveSchema = z.object({
  categoryId: uuidSchema,
});

const budgetItemSchema = z.object({
  categoryId: uuidSchema,
  baseAmount: amountSchema({
    allowZero: true,
    emptyAsZero: true,
    requiredMessage: "Escribe el presupuesto base en pesos.",
  }),
});

export const financeBudgetFormSchema = z
  .object({
    monthStart: monthStartSchema,
    items: z.preprocess(
      decodeJsonFormValue,
      z
        .array(budgetItemSchema, { error: "Los montos del presupuesto no son válidos." })
        .max(200, { error: "Demasiadas categorías en el presupuesto." }),
    ),
  })
  .superRefine((value, context) => {
    const seen = new Set<string>();
    value.items.forEach((item, index) => {
      if (seen.has(item.categoryId)) {
        context.addIssue({
          code: "custom",
          path: ["items", index, "categoryId"],
          message: "La categoría está repetida en el presupuesto.",
        });
      }
      seen.add(item.categoryId);
    });
  });

export const financeCopyBudgetSchema = z.object({
  monthStart: monthStartSchema,
});

export const financeAccountFormSchema = z.object({
  accountId: optionalUuidSchema,
  name: nameSchema,
  kind: z.enum(FINANCE_ACCOUNT_KINDS, {
    error: "Elige si es una cuenta o un ahorro.",
  }),
  initialBalance: amountSchema({
    allowZero: true,
    emptyAsZero: true,
    requiredMessage: "Escribe el saldo inicial en pesos.",
  }),
});

export const financeDebtFormSchema = z.object({
  debtId: optionalUuidSchema,
  name: nameSchema,
  initialAmount: amountSchema({
    allowZero: false,
    requiredMessage: "Escribe el saldo inicial de la deuda.",
  }),
  installmentAmount: optionalAmountSchema({
    error: "La cuota debe ser un monto entero mayor que cero.",
  }).refine((value) => value === null || value > 0, {
    error: "La cuota debe ser un monto entero mayor que cero.",
  }),
  dueDate: optionalIsoDateSchema,
  notes: optionalText(500, "Las notas no pueden superar 500 caracteres."),
});

export const financeMovementFormSchema = z
  .object({
    movementId: optionalUuidSchema,
    monthStart: monthStartSchema,
    kind: z.enum(FINANCE_MOVEMENT_KINDS, {
      error: "Elige el tipo de movimiento.",
    }),
    amount: amountSchema({
      allowZero: false,
      requiredMessage: "Escribe el monto del movimiento.",
    }),
    occurredOn: isoDateSchema,
    description: z
      .string({ error: "La descripción es obligatoria." })
      .trim()
      .min(1, { error: "La descripción es obligatoria." })
      .max(120, { error: "La descripción no puede superar 120 caracteres." }),
    accountId: uuidSchema,
    destinationAccountId: optionalUuidSchema,
    categoryId: optionalUuidSchema,
    debtId: optionalUuidSchema,
    principalAmount: optionalAmountSchema({
      error: "El capital debe ser un monto entero mayor o igual que cero.",
    }),
    interestAmount: optionalAmountSchema({
      error: "El interés debe ser un monto entero mayor o igual que cero.",
    }),
    isAdjustment: booleanSchema,
    sourceMonth: optionalMonthStartSchema,
  })
  .superRefine((value, context) => {
    const issue = (path: string, message: string) => {
      context.addIssue({ code: "custom", path: [path], message });
    };

    if (!isIsoDateInMonth(value.occurredOn, value.monthStart)) {
      issue(
        "occurredOn",
        "La fecha del movimiento debe estar dentro del mes seleccionado.",
      );
    }

    if (value.kind === "ingreso") {
      if (value.destinationAccountId !== null) {
        issue("destinationAccountId", "Un ingreso no tiene cuenta destino.");
      }
      if (value.categoryId !== null) {
        issue("categoryId", "Un ingreso no usa categoría de gasto.");
      }
      if (value.debtId !== null) {
        issue("debtId", "Un ingreso no paga deudas.");
      }
      if (value.principalAmount !== null || value.interestAmount !== null) {
        issue("principalAmount", "Un ingreso no tiene capital ni interés.");
      }
      if (value.isAdjustment) {
        issue("isAdjustment", "Un ingreso no puede ser un ajuste.");
      }
      if (value.sourceMonth !== null) {
        issue("sourceMonth", "Un ingreso no tiene mes de origen.");
      }
      return;
    }

    if (value.kind === "gasto") {
      if (value.destinationAccountId !== null) {
        issue("destinationAccountId", "Un gasto no tiene cuenta destino.");
      }
      if (value.categoryId === null) {
        issue("categoryId", "Elige una categoría de gasto.");
      }
      if (value.debtId !== null) {
        issue("debtId", "Un gasto no paga deudas.");
      }
      if (value.principalAmount !== null || value.interestAmount !== null) {
        issue("principalAmount", "Un gasto no tiene capital ni interés.");
      }
      if (value.isAdjustment) {
        if (value.sourceMonth === null) {
          issue("sourceMonth", "Elige el mes cerrado al que corresponde el ajuste.");
        } else if (value.sourceMonth >= value.monthStart) {
          issue("sourceMonth", "El ajuste debe indicar un mes cerrado anterior.");
        }
      } else if (value.sourceMonth !== null) {
        issue("sourceMonth", "Solo un ajuste indica un mes de origen.");
      }
      return;
    }

    if (value.kind === "transferencia") {
      if (value.destinationAccountId === null) {
        issue("destinationAccountId", "Elige la cuenta de destino.");
      } else if (value.destinationAccountId === value.accountId) {
        issue("destinationAccountId", "La cuenta de destino debe ser distinta.");
      }
      if (value.categoryId !== null) {
        issue("categoryId", "Una transferencia no usa categoría de gasto.");
      }
      if (value.debtId !== null) {
        issue("debtId", "Una transferencia no paga deudas.");
      }
      if (value.principalAmount !== null || value.interestAmount !== null) {
        issue("principalAmount", "Una transferencia no tiene capital ni interés.");
      }
      if (value.isAdjustment) {
        issue("isAdjustment", "Una transferencia no puede ser un ajuste.");
      }
      if (value.sourceMonth !== null) {
        issue("sourceMonth", "Una transferencia no tiene mes de origen.");
      }
      return;
    }

    // pago_deuda
    if (value.destinationAccountId !== null) {
      issue("destinationAccountId", "Un pago de deuda no tiene cuenta destino.");
    }
    if (value.debtId === null) {
      issue("debtId", "Elige la deuda que estás pagando.");
    }
    if (value.principalAmount === null) {
      issue("principalAmount", "Escribe cuánto abona al capital.");
    }
    if (value.interestAmount === null) {
      issue("interestAmount", "Escribe cuánto corresponde a intereses.");
    }
    if (
      value.principalAmount !== null &&
      value.interestAmount !== null &&
      value.principalAmount + value.interestAmount !== value.amount
    ) {
      issue("amount", "El monto debe ser igual al capital más los intereses.");
    }
    if (value.interestAmount !== null && value.interestAmount > 0) {
      if (value.categoryId === null) {
        issue("categoryId", "Elige la categoría de gasto para los intereses.");
      }
    } else if (value.categoryId !== null) {
      issue("categoryId", "Sin intereses no se usa categoría de gasto.");
    }
    if (value.isAdjustment) {
      issue("isAdjustment", "Un pago de deuda no puede ser un ajuste.");
    }
    if (value.sourceMonth !== null) {
      issue("sourceMonth", "Un pago de deuda no tiene mes de origen.");
    }
  });

export const financeVoidMovementSchema = z.object({
  movementId: uuidSchema,
});

export function createFinanceCloseMonthSchema(todayIso: string) {
  return z
    .object({
      monthStart: monthStartSchema,
      closeDate: isoDateSchema,
    })
    .superRefine((value, context) => {
      if (!isIsoDateInMonth(value.closeDate, value.monthStart)) {
        context.addIssue({
          code: "custom",
          path: ["closeDate"],
          message: "La fecha de cierre debe estar dentro del mes.",
        });
      } else if (value.closeDate > todayIso) {
        context.addIssue({
          code: "custom",
          path: ["closeDate"],
          message: "La fecha de cierre no puede ser futura.",
        });
      }
    });
}

export const financeCloseMonthSchema = createFinanceCloseMonthSchema(
  getBogotaTodayIso(),
);

export type FinanceCategoryCreateInput = z.infer<typeof financeCategoryCreateSchema>;
export type FinanceCategoryUpdateInput = z.infer<typeof financeCategoryUpdateSchema>;
export type FinanceCategoryArchiveInput = z.infer<typeof financeCategoryArchiveSchema>;
export type FinanceBudgetFormInput = z.infer<typeof financeBudgetFormSchema>;
export type FinanceAccountFormInput = z.infer<typeof financeAccountFormSchema>;
export type FinanceDebtFormInput = z.infer<typeof financeDebtFormSchema>;
export type FinanceMovementFormInput = z.infer<typeof financeMovementFormSchema>;
export type FinanceCloseMonthInput = z.infer<typeof financeCloseMonthSchema>;
