"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/fetcher";

const links = [
  { href: "/", label: "Dashboard" },
  { href: "/jobs", label: "Jobs" },
  { href: "/applications", label: "Applications" },
  { href: "/profile", label: "Profile" },
  { href: "/usage", label: "Usage" },
  { href: "/settings", label: "Settings" },
];

export function Nav() {
  const pathname = usePathname();
  const [email, setEmail] = useState<string | null>(null);
  const onLogin = pathname.startsWith("/login");

  useEffect(() => {
    if (onLogin) return;
    apiFetch<{ user: { email: string } | null }>("/api/auth/me")
      .then((r) => setEmail(r.user?.email ?? null))
      .catch(() => {});
  }, [onLogin]);

  if (onLogin) return null;

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    // A full reload clears every page's state from the previous user.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
  };

  return (
    <nav className="-mx-1 flex flex-wrap items-center gap-1">
      {links.map(({ href, label }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium ${
              active ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            {label}
          </Link>
        );
      })}
      <button
        type="button"
        onClick={logout}
        title={email ? `Signed in as ${email}` : undefined}
        className="whitespace-nowrap rounded-md px-3 py-1.5 text-sm text-slate-500 hover:bg-slate-100 hover:text-slate-900"
      >
        Sign out
      </button>
    </nav>
  );
}
