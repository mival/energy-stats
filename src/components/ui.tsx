import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

const buttonBase =
  "inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium disabled:opacity-50 cursor-pointer";
const buttonVariants = {
  primary: "bg-accent text-accent-foreground hover:opacity-90",
  secondary: "border border-border bg-surface hover:bg-background",
  danger: "border border-border bg-surface text-danger hover:bg-background",
} as const;

type Variant = keyof typeof buttonVariants;

export function Button({
  variant = "primary",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: Variant }) {
  return (
    <button
      type="submit"
      className={cx(buttonBase, buttonVariants[variant], className)}
      {...props}
    />
  );
}

export function ButtonLink({
  variant = "primary",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return (
    <Link
      className={cx(buttonBase, buttonVariants[variant], className)}
      {...props}
    />
  );
}

export const inputClass =
  "w-full rounded-md border border-border bg-surface px-3 py-2 text-base focus:outline-2 focus:outline-accent";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cx(inputClass, className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cx(inputClass, className)} {...props} />;
}

export function Field({
  label,
  children,
  hint,
  className,
}: {
  label: ReactNode;
  children: ReactNode;
  /** A short help text under the control. */
  hint?: ReactNode;
  className?: string;
}) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the control is in children
    <label className={cx("flex flex-col gap-1 text-sm", className)}>
      <span className="text-muted">{label}</span>
      {children}
      {hint ? <span className="text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cx(
        "min-w-0 rounded-lg border border-border bg-surface p-4",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function PageTitle({
  children,
  actions,
}: {
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h1 className="text-2xl font-semibold">{children}</h1>
      {actions}
    </div>
  );
}

export function Notice({
  kind = "ok",
  children,
}: {
  kind?: "ok" | "warning";
  children: ReactNode;
}) {
  if (!children) return null;
  return (
    <p
      role="status"
      className={cx(
        "mb-4 rounded-md px-3 py-2 text-sm",
        kind === "ok" ? "bg-ok-bg text-ok-fg" : "bg-warning-bg text-warning-fg",
      )}
    >
      {children}
    </p>
  );
}

/**
 * A box that scrolls a wide table. It is a named region and takes focus,
 * so a keyboard user can scroll it too.
 */
export function TableScroll({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cx("table-scroll", className)}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: a scroll container must take focus
      tabIndex={0}
      aria-label={label}
    >
      {children}
    </section>
  );
}
