"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

const inputClassName =
  "h-12 w-full rounded-md border border-input-border bg-input-bg px-4 text-body-md text-input-fg placeholder:text-input-placeholder transition-colors outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 aria-invalid:border-destructive";

type PasswordFieldProps = {
  id: string;
  name: string;
  label: string;
  autoComplete: string;
  placeholder: string;
  hint?: string;
  error?: string;
  value?: string;
  onChange?: (value: string) => void;
  toggleLabels: { show: string; hide: string };
};

export function PasswordField({
  id,
  name,
  label,
  autoComplete,
  placeholder,
  hint,
  error,
  value,
  onChange,
  toggleLabels,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const describedBy =
    [hint ? `${id}-hint` : null, error ? `${id}-error` : null]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-label font-medium text-on-surface">
        {label}
      </label>
      <div className="relative flex items-center">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          placeholder={placeholder}
          maxLength={72}
          {...(value !== undefined
            ? { value, onChange: (event) => onChange?.(event.target.value) }
            : {})}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`${inputClassName} pr-14`}
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? toggleLabels.hide : toggleLabels.show}
          aria-pressed={visible}
          aria-controls={id}
          className="absolute right-1 inline-flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-variant hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
        >
          {visible ? (
            <EyeOff className="size-5" aria-hidden="true" />
          ) : (
            <Eye className="size-5" aria-hidden="true" />
          )}
        </button>
      </div>
      {hint ? (
        <p id={`${id}-hint`} className="text-label text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-label text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
