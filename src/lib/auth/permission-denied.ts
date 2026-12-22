/**
 * Manejo de pérdida de permiso con la sesión abierta (RF-16).
 * Ante un error 403 / acceso denegado, refresca los permisos y vuelve a Hoy.
 */

export const PERMISO_DENEGADO_URL = "/hoy?aviso=sin-permiso";

export type RouterLike = {
  replace(href: string): void;
  refresh(): void;
};

type ErrorLike = {
  code?: unknown;
  status?: unknown;
  message?: unknown;
};

const DENIED_CODES = new Set(["403", "42501", "PGRST301"]);

export function isPermissionDeniedError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const { code, status, message } = error as ErrorLike;

  if (status === 403) {
    return true;
  }

  if (typeof code === "string" && DENIED_CODES.has(code)) {
    return true;
  }

  if (
    typeof message === "string" &&
    /permission denied|acceso denegado/i.test(message)
  ) {
    return true;
  }

  return false;
}

/**
 * Devuelve `true` si el error era de permiso denegado y ya se redirigió.
 */
export function handlePermissionDenied(
  router: RouterLike,
  error: unknown,
): boolean {
  if (!isPermissionDeniedError(error)) {
    return false;
  }

  router.replace(PERMISO_DENEGADO_URL);
  router.refresh();
  return true;
}
