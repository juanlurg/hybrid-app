"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

/**
 * Three destinations: what I do now, how the season goes, my things. Every
 * other screen belongs to one of them, and that tab stays lit while you are
 * there — you are never nowhere.
 */
const PRIMARY: ReadonlyArray<{
  href: string;
  label: string;
  owns: readonly string[];
}> = [
  { href: "/", label: "Hoy", owns: ["/dia", "/semana", "/movilidad", "/extra", "/sesion"] },
  { href: "/temporada", label: "Temporada", owns: ["/editor", "/generar"] },
  { href: "/tu", label: "Tú", owns: [] },
];

function isActive(pathname: string, item: (typeof PRIMARY)[number]) {
  return (
    (item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)) ||
    item.owns.some((p) => pathname.startsWith(p))
  );
}

/**
 * Phone: the page scrolls and the tab bar stays, on the field of the screen
 * above it. Desktop: an ink rail on the left, the same screens beside it.
 */
export function AppShell({
  children,
  seasonLabel,
  backupDue,
}: {
  children: ReactNode;
  seasonLabel?: string;
  /** The last backup is old enough to put a dot on Tú. */
  backupDue: boolean;
}) {
  const pathname = usePathname();
  // The runner pins its own actions to the bottom edge; a tab strip directly
  // under "Hecho" is pure mis-tap surface mid-set.
  const inRunner = pathname.startsWith("/sesion/");

  const tab = (item: (typeof PRIMARY)[number]) => (
    <span className="relative">
      {item.label}
      {item.href === "/tu" && backupDue ? (
        <span
          className="absolute top-0.5 -right-3 h-2 w-2 rounded-full bg-current"
          role="img"
          aria-label="Copia de seguridad pendiente"
        />
      ) : null}
    </span>
  );

  return (
    <div className="shell flex min-h-dvh flex-col bg-field text-on md:flex-row">
      <nav className="k-ink sticky top-0 hidden h-dvh w-[216px] flex-none flex-col bg-field px-3 py-7 text-on md:flex">
        <div className="px-3 text-lead">Bloques</div>
        {seasonLabel ? (
          <div className="mt-1 px-3 text-small text-mut">{seasonLabel}</div>
        ) : null}
        <div className="mt-8 flex flex-col gap-1">
          {PRIMARY.map((item) => {
            const active = isActive(pathname, item);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-12 items-center rounded-md px-3 text-name",
                  active ? "bg-well text-on" : "text-mut hover:text-on",
                )}
              >
                {tab(item)}
              </Link>
            );
          })}
        </div>
      </nav>

      <main className="flex min-w-0 flex-1 flex-col">{children}</main>

      {inRunner ? null : (
        <nav className="fixed inset-x-0 bottom-0 z-30 grid h-(--nav) grid-cols-3 bg-field pb-(--safe-bottom) text-on md:hidden">
          {PRIMARY.map((item) => {
            const active = isActive(pathname, item);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex items-center justify-center text-[17px]",
                  active
                    ? "font-extrabold text-fig after:absolute after:bottom-3 after:h-1 after:w-6 after:rounded-full after:bg-current"
                    : "font-semibold text-mut",
                )}
              >
                {tab(item)}
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
