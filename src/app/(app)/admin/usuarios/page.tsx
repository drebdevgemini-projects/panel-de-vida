import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";

import { CreateUserSection } from "@/components/admin/create-user-section";
import { ManagedUserCard } from "@/components/admin/managed-user-card";
import {
  buildAdminMatrix,
  getInitial,
  type AdminMatrixUser,
  type AdminPermissionRow,
  type AdminProfileRow,
} from "@/lib/admin/admin-matrix";
import { getPanelContext } from "@/lib/app/panel-context";
import { APP_MODULES, MODULE_CATALOG } from "@/lib/auth/module-access";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Usuarios y permisos",
};

export default function AdminUsuariosPage() {
  return (
    <main className="flex flex-1 flex-col gap-5 px-5 pt-2 pb-6">
      <Suspense fallback={<AdminSkeleton />}>
        <AdminContent />
      </Suspense>
    </main>
  );
}

async function AdminContent() {
  const { profile } = await getPanelContext();

  if (!profile.is_admin) {
    redirect("/hoy?aviso=sin-permiso");
  }

  const supabase = await createClient();
  const [profilesResult, permissionsResult] = await Promise.all([
    supabase
      .from("profiles")
      .select(
        "id, email, display_name, is_admin, is_active, must_change_password",
      ),
    supabase
      .from("user_module_permissions")
      .select("user_id, module, level"),
  ]);

  if (profilesResult.error || permissionsResult.error) {
    throw new Error("No se pudieron cargar los usuarios.");
  }

  const users = buildAdminMatrix(
    (profilesResult.data ?? []) as AdminProfileRow[],
    (permissionsResult.data ?? []) as AdminPermissionRow[],
  );

  return (
    <div className="flex flex-1 flex-col gap-5">
      <CreateUserSection totalUsers={users.length} />

      <section
        aria-label="Integrantes y permisos por módulo"
        className="flex flex-col gap-4"
      >
        {users.map((user) =>
          user.isAdmin ? (
            <AdminFixedCard key={user.id} user={user} />
          ) : (
            <ManagedUserCard key={user.id} user={user} />
          ),
        )}
      </section>
    </div>
  );
}

function AdminFixedCard({ user }: { user: AdminMatrixUser }) {
  return (
    <article className="flex flex-col gap-4 rounded-xl bg-card-neutral p-5">
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden="true"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-label font-medium text-on-primary"
          >
            {getInitial(user.displayName)}
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="text-body-lg break-words text-on-surface">
              {user.displayName}
            </h2>
            <p className="text-label text-on-surface-variant">
              Administrador · {user.isActive ? "Activo" : "Desactivado"}
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-surface px-3 py-1 text-label text-on-surface">
          Admin (fijo)
        </span>
      </header>

      <p className="-mt-2 break-words text-label text-on-surface-variant">
        {user.email}
      </p>

      <div className="flex flex-col gap-3 border-t border-outline pt-4">
        {APP_MODULES.map((module) => (
          <div
            key={module}
            className="flex min-h-11 items-center justify-between gap-3"
          >
            <span className="text-body-md text-on-surface">
              {MODULE_CATALOG[module].shortLabel}
            </span>
            <span className="text-label text-on-surface-variant">
              Acceso total
            </span>
          </div>
        ))}
      </div>
    </article>
  );
}

function AdminSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-1 flex-col gap-5"
    >
      <span className="sr-only">Cargando usuarios y permisos…</span>
      <div aria-hidden="true" className="flex flex-col gap-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-1 flex-col gap-2">
            <div className="h-9 w-52 animate-pulse rounded-full bg-surface-variant" />
            <div className="h-5 w-44 animate-pulse rounded-full bg-surface-variant" />
          </div>
          <div className="h-11 w-32 animate-pulse rounded-full bg-surface-variant" />
        </div>
        <div className="h-20 animate-pulse rounded-xl bg-surface-variant" />
        <div className="h-48 animate-pulse rounded-xl bg-surface-variant" />
        <div className="h-72 animate-pulse rounded-xl bg-surface-variant" />
        <div className="h-72 animate-pulse rounded-xl bg-surface-variant" />
      </div>
    </div>
  );
}
