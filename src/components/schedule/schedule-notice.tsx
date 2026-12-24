import Link from "next/link";
import { ArrowLeft, CircleAlert } from "lucide-react";

export function ScheduleNotice({
  title,
  message,
  href,
  linkLabel,
}: {
  title: string;
  message: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <section
      role="status"
      className="flex flex-col gap-4 rounded-xl bg-card-neutral p-5"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface text-on-surface">
          <CircleAlert className="size-5" aria-hidden="true" />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-heading-sm text-balance text-on-surface">
            {title}
          </h2>
          <p className="text-body-md text-pretty text-on-surface-variant">
            {message}
          </p>
        </div>
      </div>
      {href && linkLabel ? (
        <Link
          href={href}
          className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-full bg-primary px-5 text-label text-on-primary transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span className="text-label">{linkLabel}</span>
        </Link>
      ) : null}
    </section>
  );
}
