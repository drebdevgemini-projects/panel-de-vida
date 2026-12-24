import type { ReactNode } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";

export function ScheduleHeader({
  title,
  subtitle,
  canCreate = false,
  createHref = "/horario/nueva",
  rightSlot,
}: {
  title: string;
  subtitle: string;
  canCreate?: boolean;
  createHref?: string;
  rightSlot?: ReactNode;
}) {
  return (
    <header className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="font-heading text-heading-lg text-balance text-on-surface">
          {title}
        </h1>
        <p className="text-label text-on-surface-variant tabular-nums">
          {subtitle}
        </p>
      </div>
      {rightSlot ? (
        <div className="shrink-0">{rightSlot}</div>
      ) : canCreate ? (
        <Link
          href={createHref}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full border border-primary bg-primary px-4 text-label text-on-primary transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <Plus className="size-4" aria-hidden="true" />
          <span className="text-label">Nueva</span>
        </Link>
      ) : null}
    </header>
  );
}
