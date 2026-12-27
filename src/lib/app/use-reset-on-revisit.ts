"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Con `cacheComponents: true` en Next.js 16, las rutas de creación (`/nuevo`,
 * `/nueva`) pueden conservarse ocultas en memoria mediante `<Activity>` junto
 * con su `useState` y `useActionState`. Cuando la ruta se oculta tras haber
 * estado activa y vuelve a mostrarse, incrementa `formKey` para remontar el
 * formulario completamente limpio sin exigir refrescar la página.
 */
export function useCreateFormResetKey(enabled: boolean): {
  formKey: number;
  bumpFormKey: () => void;
} {
  const [formKey, setFormKey] = useState(0);
  const mountedAtRef = useRef(0);
  const wasHiddenAfterUseRef = useRef(false);

  const bumpFormKey = useCallback(() => {
    setFormKey((current) => current + 1);
  }, []);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    mountedAtRef.current = Date.now();
    if (wasHiddenAfterUseRef.current) {
      wasHiddenAfterUseRef.current = false;
      queueMicrotask(() => {
        setFormKey((current) => current + 1);
      });
    }
    return () => {
      if (Date.now() - mountedAtRef.current >= 80) {
        wasHiddenAfterUseRef.current = true;
      }
    };
  }, [enabled]);

  return { formKey, bumpFormKey };
}
