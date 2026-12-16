"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useId } from "react";

/**
 * The account menu in the top bar: links to the setup pages and the logout button.
 * It is navigation, not an application menu: a native popover with links in the Tab order.
 */
export function AccountMenu({
  label,
  links,
  children,
}: {
  /** Text of the button, for example the user name. */
  label: string;
  links: { href: string; label: string }[];
  /** More items at the end of the menu, for example the logout form. */
  children?: ReactNode;
}) {
  const pathname = usePathname();
  const id = `account-menu-${useId()}`;

  // A client navigation keeps the layout. Close the menu when the page changes.
  useEffect(() => {
    if (!pathname) return;
    const menu = document.getElementById(id);
    if (menu?.matches(":popover-open")) menu.hidePopover();
  }, [pathname, id]);

  const current = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      <button
        type="button"
        className="account-button inline-flex cursor-pointer items-center gap-1 rounded-md px-2 text-sm hover:bg-background"
        popoverTarget={id}
        aria-controls={id}
      >
        {label}
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <ul
        id={id}
        popover="auto"
        className="account-menu min-w-48 rounded-lg border border-border bg-surface p-1 text-foreground shadow-lg"
      >
        {links.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              aria-current={current(l.href) ? "page" : undefined}
              className="flex w-full rounded-md px-3 py-2 text-sm hover:bg-background"
            >
              {l.label}
            </Link>
          </li>
        ))}
        {children ? (
          <li className="mt-1 border-t border-border pt-1">{children}</li>
        ) : null}
      </ul>
    </>
  );
}
