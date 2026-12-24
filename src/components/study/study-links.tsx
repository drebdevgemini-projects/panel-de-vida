import { ExternalLink, Link2 } from "lucide-react";

import type { StudyLink } from "@/lib/study/types";

export function StudyLinks({
  links,
  label = "Enlaces oficiales",
  hideLabel = false,
}: {
  links: StudyLink[];
  label?: string;
  hideLabel?: boolean;
}) {
  if (links.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-2">
      {hideLabel ? null : (
        <h3 className="text-label font-medium text-on-surface">{label}</h3>
      )}
      <ul className="flex flex-col gap-2">
        {links.map((link, index) => (
          <li key={`${link.url}-${index}`}>
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-11 items-center gap-2 rounded-lg border border-outline bg-surface px-3 py-2 text-label text-on-surface transition-colors hover:bg-surface-variant focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Link2 className="size-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 break-all">
                {link.label || link.url}
              </span>
              <ExternalLink
                className="size-4 shrink-0 text-on-surface-variant"
                aria-hidden="true"
              />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
