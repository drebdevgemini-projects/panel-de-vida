"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Check, CircleAlert, LoaderCircle } from "lucide-react";

import { completeSessionAction } from "@/app/actions/study/complete-session";
import { Button } from "@/components/ui/button";
import {
  INITIAL_COMPLETE_SESSION_STATE,
  type CompleteSessionState,
} from "@/lib/study/state";

export function CompleteSessionButton({
  sessionId,
  fullWidth = false,
}: {
  sessionId: string;
  fullWidth?: boolean;
}) {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState<
    CompleteSessionState,
    FormData
  >(completeSessionAction, INITIAL_COMPLETE_SESSION_STATE);

  useEffect(() => {
    if (state.status === "success") {
      router.refresh();
    }
  }, [state, router]);

  return (
    <form
      action={formAction}
      aria-busy={isPending}
      className={`flex flex-col gap-2 ${fullWidth ? "w-full" : ""}`}
    >
      <input type="hidden" name="sessionId" value={sessionId} />
      <Button
        type="submit"
        disabled={isPending}
        className={`h-11 ${fullWidth ? "w-full" : ""}`}
      >
        {isPending ? (
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <Check className="size-4" aria-hidden="true" />
        )}
        <span className="text-label">
          {isPending ? "Marcando como abordado…" : "Marcar como abordado"}
        </span>
      </Button>

      {state.status === "error" && state.message ? (
        <p
          role="alert"
          className="flex items-start gap-1.5 text-label text-pretty text-destructive"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{state.message}</span>
        </p>
      ) : null}
    </form>
  );
}
