"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Main navigation links. The link of the current section has aria-current="page". */
export function NavLinks({
  links,
}: {
  links: { href: string; label: string }[];
}) {
  const pathname = usePathname();
  const current = (href: string) =>
    href === "/"
      ? pathname === "/"
      : pathname === href || pathname.startsWith(`${href}/`);
  return (
    <ul className="flex flex-wrap items-center gap-x-4">
      {links.map((l) => (
        <li key={l.href}>
          <Link
            href={l.href}
            aria-current={current(l.href) ? "page" : undefined}
            className="text-sm hover:text-accent"
          >
            {l.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
