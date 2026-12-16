import Link from "next/link";
import { type ComponentProps, useId } from "react";

const paths = {
  // Settings.
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
    </>
  ),
  // Edit.
  pencil: (
    <>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </>
  ),
  // Delete.
  bin: (
    <>
      <path d="M3 6h18" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <path d="m19 6-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    </>
  ),
} as const;

export type IconName = keyof typeof paths;

/** A decorative icon. The control around it gives the accessible name. */
export function Icon({
  name,
  className,
}: {
  name: IconName;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={className ?? "h-5 w-5"}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

const iconControl =
  "icon-button inline-flex shrink-0 items-center justify-center rounded-md text-muted hover:bg-background hover:text-foreground";

/** The interestfor attribute. React types do not list it yet, React passes it to the DOM. */
function interest(target: string) {
  return { interestfor: target } as ComponentProps<"a">;
}

/**
 * A tooltip after an icon control. It repeats the accessible name, so it needs no ARIA
 * (Modern Web Guidance: tooltip).
 */
export function Tooltip({ id, children }: { id: string; children: string }) {
  return (
    <span id={id} popover="hint" className="tooltip">
      {children}
    </span>
  );
}

/** An icon-only link with a tooltip. */
export function IconLink({
  href,
  label,
  icon,
  className,
}: {
  href: string;
  label: string;
  icon: IconName;
  className?: string;
}) {
  const tip = `tip-${useId()}`;
  return (
    <>
      <Link
        href={href}
        aria-label={label}
        className={`${iconControl} ${className ?? ""}`}
        {...interest(tip)}
      >
        <Icon name={icon} />
      </Link>
      <Tooltip id={tip}>{label}</Tooltip>
    </>
  );
}

export { iconControl, interest };
