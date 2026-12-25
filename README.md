# Panel de vida familiar

PWA familiar (mobile-first) para organizar el horario semanal, las finanzas en pesos colombianos y el estudio bíblico de un hogar de unas 5 personas. Stack: Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS v4 + shadcn/ui + Supabase (Auth + Postgres con RLS).

Este repositorio es privado. La guía de trabajo para agentes está en `AGENTS.md`; los requisitos en `docs/prd.md`, `docs/constitution.md` y `specs/001…004/`.

## Requisitos

- Node.js 20.9 o superior y npm.
- Un archivo `.env.local` en la raíz (ignorado por git) con:
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  - `SUPABASE_SECRET_KEY` (solo servidor: acciones de administración)

No hay registro abierto: las cuentas las crea el administrador desde la app.

## Comandos

En PowerShell de esta máquina usa `npm.cmd` / `npx.cmd` (los `.ps1` están bloqueados).

```powershell
npm.cmd install
npm.cmd run dev      # http://localhost:3000
npx.cmd tsc --noEmit # verificación de tipos
npm.cmd run build    # build de producción
npm.cmd run start
npm.cmd run lint
npm.cmd test         # pruebas unitarias (node --test)
```

## Diseño y PWA

- Tokens visuales en 3 capas: `src/styles/tokens.css` (primitivos → semánticos → componente). No uses hexadecimales sueltos en componentes.
- Tipografía: Source Serif 4 (titulares) e Inter (cuerpo y UI) vía `next/font/google`.
- Manifiesto: `src/app/manifest.ts`; iconos en `public/icons/`.
- Service Worker y offline: `public/sw.js` cachea activos estáticos propios (`/_next/static/` e `/icons/`) y las vistas ya abiertas de Horario (`/horario*`), Estudio bíblico (`/estudio*`) y Finanzas (`/finanzas*`) con estrategia network-first; Finanzas añade cola local IndexedDB por usuario con sincronización FIFO idempotente al recuperar red. Nunca cachea POST, API ni Supabase, y se registra solo en producción.
