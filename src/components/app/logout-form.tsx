"use client";

import { useFormStatus } from "react-dom";
import { LoaderCircle, LogOut } from "lucide-react";

import { logoutAction } from "@/app/actions/auth/logout";
import { Button } from "@/components/ui/button";

const STUDY_CACHE_NAME = "panel-familiar-study-v1";
const SCHEDULE_CACHE_NAME = "panel-familiar-schedule-v1";

function clearOfflineModuleCaches() {
  try {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.controller?.postMessage("CLEAR_STUDY_CACHE");
      navigator.serviceWorker.controller?.postMessage("CLEAR_SCHEDULE_CACHE");
    }
  } catch {
    // La limpieza de caché no debe impedir cerrar sesión.
  }
  try {
    if ("caches" in window) {
      void caches.delete(STUDY_CACHE_NAME);
      void caches.delete(SCHEDULE_CACHE_NAME);
    }
  } catch {
    // La limpieza de caché no debe impedir cerrar sesión.
  }
}

function LogoutSubmitButton() {
  const { pending } = useFormStatus();

  return (
    <Button
      type="submit"
      variant="outline"
      disabled={pending}
      className="h-11 border-primary bg-surface px-4 text-on-surface"
    >
      {pending ? (
        <LoaderCircle
          className="size-4 animate-spin"
          aria-hidden="true"
        />
      ) : (
        <LogOut className="size-4" aria-hidden="true" />
      )}
      <span className="text-label">
        {pending ? "Cerrando sesión…" : "Cerrar sesión"}
      </span>
    </Button>
  );
}

export function LogoutForm() {
  return (
    <form action={logoutAction} onSubmit={clearOfflineModuleCaches}>
      <LogoutSubmitButton />
    </form>
  );
}
