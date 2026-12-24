import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export function StudyBackLink({
  href,
  label,
}: {
  href: string;
  label: string;
}) {
  return (
    <Link
      href={href}
      prefetch={false}
      className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-full px-2 -ml-2 text-label text-on-surface-variant transition-colors hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </Link>
  );
}

export function StudyPageHeader({
  backHref,
  backLabel,
  eyebrow,
  title,
  description,
}: {
  backHref: string;
  backLabel: string;
  eyebrow?: string;
  title: string;
  description?: string;
}) {
  return (
    <header className="flex flex-col gap-3">
      <StudyBackLink href={backHref} label={backLabel} />
      <div className="flex flex-col gap-1">
        {eyebrow ? (
          <span className="text-label text-on-surface-variant">{eyebrow}</span>
        ) : null}
        <h1 className="font-heading text-heading-lg text-balance text-on-surface">
          {title}
        </h1>
        {description ? (
          <p className="text-body-md text-pretty text-on-surface-variant">
            {description}
          </p>
        ) : null}
      </div>
    </header>
  );
}
