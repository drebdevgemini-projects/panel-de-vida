import type {
  ActivityFormState,
  OccurrenceActionState,
} from "./state.ts";

export const MENSAJE_SIN_CONEXION_ESCRITURA =
  "Estás sin conexión. Conéctate a internet para guardar cambios; puedes seguir consultando esta vista.";

function isNextInternalSignal(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const digest = (error as { digest?: unknown }).digest;
  return typeof digest === "string" && digest.startsWith("NEXT_");
}

function defaultIsOnline(): boolean {
  if (typeof navigator === "undefined") {
    return true;
  }
  return navigator.onLine !== false;
}

/**
 * Envuelve una Server Action en el cliente para que, cuando el dispositivo
 * está sin conexión o la petición de red falla, devuelva un estado de error
 * claro en español sin desmontar la vista cacheada ni simular éxito (RF-45).
 */
export function wrapOfflineSafeAction<TState>(
  serverAction: (prevState: TState, formData: FormData) => Promise<TState>,
  buildOfflineState: (message: string) => TState,
  isOnline: () => boolean = defaultIsOnline,
): (prevState: TState, formData: FormData) => Promise<TState> {
  return async (prevState: TState, formData: FormData): Promise<TState> => {
    if (!isOnline()) {
      return buildOfflineState(MENSAJE_SIN_CONEXION_ESCRITURA);
    }
    try {
      return await serverAction(prevState, formData);
    } catch (error) {
      if (isNextInternalSignal(error)) {
        throw error;
      }
      return buildOfflineState(MENSAJE_SIN_CONEXION_ESCRITURA);
    }
  };
}

export function withOfflineActivityFormAction(
  serverAction: (
    prevState: ActivityFormState,
    formData: FormData,
  ) => Promise<ActivityFormState>,
) {
  return wrapOfflineSafeAction<ActivityFormState>(serverAction, (message) => ({
    status: "error",
    message,
    fieldErrors: {},
    code: "server",
  }));
}

export function withOfflineOccurrenceAction(
  serverAction: (
    prevState: OccurrenceActionState,
    formData: FormData,
  ) => Promise<OccurrenceActionState>,
) {
  return wrapOfflineSafeAction<OccurrenceActionState>(
    serverAction,
    (message) => ({
      status: "error",
      message,
      code: "server",
    }),
  );
}
