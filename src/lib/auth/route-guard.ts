/**
 * Reglas puras de acceso por ruta (RF-1, RF-7, RF-9, RF-15).
 * Se mantienen sin dependencias de Next/Supabase para probarlas con `node --test`.
 */

export type GuardProfile = {
  is_active: boolean;
  is_admin: boolean;
  must_change_password: boolean;
};

export type GuardDecision =
  | { action: "next" }
  | { action: "redirect"; location: string }
  | { action: "sign-out"; location: string };

type GuardInput = {
  pathname: string;
  hasSession: boolean;
  profile: GuardProfile | null;
};

function matchesPath(pathname: string, base: string) {
  return pathname === base || pathname.startsWith(`${base}/`);
}

export function decideRoute({
  pathname,
  hasSession,
  profile,
}: GuardInput): GuardDecision {
  const isAcceso = pathname === "/acceso";
  const isCambiarClave = pathname === "/cambiar-clave";
  const isRoot = pathname === "/";
  const isAdminRoute = matchesPath(pathname, "/admin");
  const isProtectedRoute =
    isRoot ||
    isCambiarClave ||
    isAdminRoute ||
    matchesPath(pathname, "/hoy") ||
    matchesPath(pathname, "/ajustes") ||
    matchesPath(pathname, "/estudio") ||
    matchesPath(pathname, "/horario") ||
    matchesPath(pathname, "/finanzas");

  if (!hasSession) {
    return isProtectedRoute
      ? { action: "redirect", location: "/acceso" }
      : { action: "next" };
  }

  // Sesión válida en Auth pero sin perfil en `profiles`: no puede operar.
  if (!profile) {
    return { action: "sign-out", location: "/acceso" };
  }

  if (!profile.is_active) {
    return { action: "sign-out", location: "/acceso?estado=desactivado" };
  }

  if (profile.must_change_password) {
    return isCambiarClave
      ? { action: "next" }
      : { action: "redirect", location: "/cambiar-clave" };
  }

  if (isRoot || isAcceso || isCambiarClave) {
    return { action: "redirect", location: "/hoy" };
  }

  if (isAdminRoute && !profile.is_admin) {
    return { action: "redirect", location: "/hoy?aviso=sin-permiso" };
  }

  return { action: "next" };
}
