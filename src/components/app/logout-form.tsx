"use client";

import { useFormStatus } from "react-dom";
import { LoaderCircle, LogOut } from "lucide-react";

import { logoutAction } from "@/app/actions/auth/logout";
import { Button } from "@/components/ui/button";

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
    <form action={logoutAction}>
      <LogoutSubmitButton />
    </form>
  );
}
