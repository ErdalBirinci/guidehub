"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string; badge?: number };

export function DashboardNav({ items, mobile = false }: { items: NavItem[]; mobile?: boolean }) {
  const pathname = usePathname() || "";

  if (mobile) {
    return (
      <nav aria-label="Dashboard" className="-mx-1 flex gap-1 overflow-x-auto pb-1">
        {items.map((item) => {
          const active = pathname === item.href || (item.href !== pathname && pathname.startsWith(`${item.href}/`));
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium ${
                active ? "bg-petrol-800 text-white" : "bg-white text-slate-700 border border-line"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav aria-label="Dashboard" className="space-y-0.5">
      {items.map((item) => {
        const active = pathname === item.href || (item.href !== pathname && pathname.startsWith(`${item.href}/`));
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              active
                ? "bg-petrol-800 text-white"
                : "text-slate-700 hover:bg-petrol-50 hover:text-petrol-900"
            }`}
          >
            <span>{item.label}</span>
            {item.badge && item.badge > 0 ? (
              <span
                className={`ml-2 rounded-full px-1.5 py-0.5 text-[0.6875rem] font-semibold ${
                  active ? "bg-white/20 text-white" : "bg-orange-100 text-orange-700"
                }`}
              >
                {item.badge}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
