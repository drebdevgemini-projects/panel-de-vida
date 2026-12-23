/**
 * Reglas puras sobre la cuenta objetivo de una acción de administración.
 * La cuenta del administrador es una fila fija y no puede modificarse.
 */

import {
  MENSAJE_ADMIN_FIJO,
  MENSAJE_NO_AUTODESACTIVAR,
  MENSAJE_USUARIO_NO_ENCONTRADO,
} from "./admin-errors.ts";

export type TargetRuleFailure = "not_found" | "admin_fijo" | "self_deactivate";

export type TargetRuleResult =
  | { ok: true }
  | { ok: false; reason: TargetRuleFailure };

export function canModifyManagedUser(
  target: { is_admin: boolean } | null,
): TargetRuleResult {
  if (!target) {
    return { ok: false, reason: "not_found" };
  }
  if (target.is_admin) {
    return { ok: false, reason: "admin_fijo" };
  }
  return { ok: true };
}

export function canSetUserActive({
  callerId,
  target,
  active,
}: {
  callerId: string;
  target: { id: string; is_admin: boolean } | null;
  active: boolean;
}): TargetRuleResult {
  if (!target) {
    return { ok: false, reason: "not_found" };
  }
  if (target.is_admin) {
    if (!active && target.id === callerId) {
      return { ok: false, reason: "self_deactivate" };
    }
    return { ok: false, reason: "admin_fijo" };
  }
  return { ok: true };
}

export function getTargetRuleMessage(reason: TargetRuleFailure): string {
  if (reason === "not_found") {
    return MENSAJE_USUARIO_NO_ENCONTRADO;
  }
  if (reason === "self_deactivate") {
    return MENSAJE_NO_AUTODESACTIVAR;
  }
  return MENSAJE_ADMIN_FIJO;
}
