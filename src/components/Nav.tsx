"use client";

import {
  Briefcase,
  ChartColumn,
  ChevronDown,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  UserRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/fetcher";
import { ThemeToggle } from "./ThemeToggle";
import { cx } from "./ui";

const links = [
  { href: "/", label: "Dashboard", Icon: LayoutDashboard },
  { href: "/jobs", label: "Jobs", Icon: Briefcase },
  { href: "/applications", label: "Applications", Icon: ClipboardList },
  { href: "/profile", label: "Profile", Icon: UserRound },
  { href: "/usage", label: "Usage", Icon: ChartColumn },
];

interface Me {
  email: string;
  name: string;
}

async function logout() {
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
  // A full reload clears every page's state from the previous user.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/login");
}

function initials(me: Me): string {
  const source = me.name.trim() || me.email.split("@")[0];
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

function UserMenu({ me }: { me: Me }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 rounded-full p-0.5 pe-2 transition-colors hover:bg-surface-2"
      >
        <span className="grid size-8 place-items-center rounded-full bg-primary text-xs font-semibold text-on-primary">
          {initials(me)}
        </span>
        <ChevronDown className={cx("size-4 text-muted transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <div role="menu" className="absolute end-0 z-30 mt-2 w-64 animate-rise rounded-xl border border-line bg-surface p-1.5 shadow-pop">
          <div className="border-b border-line px-3 py-2">
            {me.name && <p className="truncate text-sm font-medium text-fg">{me.name}</p>}
            <p className="truncate text-xs text-muted">{me.email}</p>
          </div>
          <div className="px-3 py-2.5">
            <p className="mb-1.5 text-xs font-medium text-muted">Theme</p>
            <ThemeToggle withLabels />
          </div>
          <Link
            role="menuitem"
            href="/settings"
            onClick={() => setOpen(false)}
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-fg hover:bg-surface-2"
          >
            <Settings className="size-4 text-muted" aria-hidden /> Settings
          </Link>
          <button
            role="menuitem"
            type="button"
            onClick={logout}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-danger hover:bg-danger-soft"
          >
            <LogOut className="size-4" aria-hidden /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export function Nav() {
  const pathname = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  const [openFor, setOpenFor] = useState<string | null>(null);
  const onLogin = pathname.startsWith("/login");
  // The mobile menu belongs to the page it was opened on, so it closes on navigation.
  const mobileOpen = openFor === pathname;

  useEffect(() => {
    if (onLogin) return;
    apiFetch<{ user: Me | null }>("/api/auth/me")
      .then((r) => setMe(r.user))
      .catch(() => {});
  }, [onLogin]);

  if (onLogin) return <ThemeToggle />;

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <>
      <nav className="hidden items-center gap-0.5 md:flex" aria-label="Main">
        {links.map(({ href, label, Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={isActive(href) ? "page" : undefined}
            className={cx(
              "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
              isActive(href) ? "bg-primary-soft text-primary-strong" : "text-muted hover:bg-surface-2 hover:text-fg",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </Link>
        ))}
      </nav>

      <div className="flex items-center gap-2">
        {me && <UserMenu me={me} />}
        <button
          type="button"
          className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg md:hidden"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          onClick={() => setOpenFor(mobileOpen ? null : pathname)}
        >
          {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>

      {mobileOpen && (
        <nav className="absolute inset-x-0 top-full animate-rise border-b border-line bg-surface p-3 shadow-pop md:hidden" aria-label="Main">
          <div className="mx-auto grid max-w-5xl grid-cols-2 gap-1.5">
            {[...links, { href: "/settings", label: "Settings", Icon: Settings }].map(({ href, label, Icon }) => (
              <Link
                key={href}
                href={href}
                className={cx(
                  "flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium",
                  isActive(href) ? "bg-primary-soft text-primary-strong" : "text-fg hover:bg-surface-2",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {label}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </>
  );
}
