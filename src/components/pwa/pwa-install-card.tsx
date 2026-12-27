"use client";

import { useEffect, useState } from "react";
import { ChevronDown, CircleCheck, Download, Smartphone } from "lucide-react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

function detectStandalone(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    nav.standalone === true
  );
}

export function PwaInstallCard() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(display-mode: standalone)");
    const syncStandalone = () => {
      setIsStandalone(detectStandalone());
    };
    syncStandalone();

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
    };

    mediaQuery.addEventListener("change", syncStandalone);
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      mediaQuery.removeEventListener("change", syncStandalone);
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt,
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  async function handleInstallClick() {
    if (!deferredPrompt || installing) {
      return;
    }
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
      }
    } catch {
      // Si el navegador cancela el diálogo, siguen disponibles los pasos manuales.
    } finally {
      setInstalling(false);
    }
  }

  return (
    <section aria-labelledby="pwa-titulo">
      <details className="group rounded-xl bg-card-accent text-card-accent-fg">
        <summary className="flex min-h-11 cursor-pointer list-none items-start justify-between gap-3 rounded-xl p-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
          <h2
            id="pwa-titulo"
            className="flex min-w-0 flex-col gap-1 text-balance"
          >
            <span className="font-sans text-label font-normal">
              Aplicación móvil (PWA)
            </span>
            <span className="font-heading text-heading-sm text-card-accent-fg">
              {isStandalone
                ? "Aplicación instalada"
                : "Instalar en el celular"}
            </span>
          </h2>
          <span className="mt-0.5 flex shrink-0 items-center gap-2">
            <Smartphone className="size-5" aria-hidden="true" />
            <ChevronDown
              className="size-5 transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </span>
        </summary>

        <div className="flex flex-col gap-4 px-5 pb-5">
          <p className="text-body-md text-pretty">
            {isStandalone
              ? "Ya estás usando el panel como aplicación desde tu pantalla de inicio, con acceso rápido incluso sin conexión."
              : "Ábrela desde la pantalla de inicio, sin la barra del navegador y con acceso rápido aunque no tengas conexión."}
          </p>

          {isStandalone ? (
            <p
              role="status"
              className="inline-flex min-h-11 w-fit items-center gap-2 rounded-full bg-surface/80 px-4 text-label text-on-surface"
            >
              <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
              <span>Instalada en este dispositivo</span>
            </p>
          ) : null}

          {!isStandalone && deferredPrompt ? (
            <button
              type="button"
              disabled={installing}
              onClick={() => void handleInstallClick()}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-5 text-body-md text-on-primary transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
            >
              <Download className="size-4 shrink-0" aria-hidden="true" />
              <span className="text-body-md">
                {installing ? "Abriendo instalador…" : "Instalar aplicación ahora"}
              </span>
            </button>
          ) : null}

          {!isStandalone ? (
            <div className="flex flex-col gap-3">
              <div className="rounded-lg bg-surface/70 p-4">
                <h3 className="text-label font-medium">En Android (Chrome)</h3>
                <ol className="mt-1 flex list-decimal flex-col gap-1 pl-4 text-label text-pretty">
                  <li>Abre el panel en Chrome.</li>
                  <li>
                    Toca el botón de arriba o el menú de tres puntos y elige
                    «Instalar app» o «Añadir a pantalla de inicio».
                  </li>
                  <li>Confirma para añadir el ícono a tu pantalla de inicio.</li>
                </ol>
              </div>

              <div className="rounded-lg bg-surface/70 p-4">
                <h3 className="text-label font-medium">En iPhone (Safari)</h3>
                <ol className="mt-1 flex list-decimal flex-col gap-1 pl-4 text-label text-pretty">
                  <li>Abre el panel en Safari.</li>
                  <li>
                    Toca el botón Compartir (el cuadro con la flecha hacia
                    arriba).
                  </li>
                  <li>
                    Elige «Añadir a pantalla de inicio» y confirma en «Añadir».
                  </li>
                </ol>
              </div>
            </div>
          ) : null}
        </div>
      </details>
    </section>
  );
}
