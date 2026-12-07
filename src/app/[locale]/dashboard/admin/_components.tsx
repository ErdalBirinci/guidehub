import Link from "next/link";
import type { ReactNode } from "react";
import { Badge, Pagination } from "@/components/ui/primitives";
import { statusLabel } from "@/lib/status";
import type { Dict } from "@/lib/i18n";

export type AdminT = (key: keyof Dict, vars?: Record<string, string | number>) => string;

export function StateBadge({ t, status }: { t: AdminT; status: string | null | undefined }) {
  const { label, tone } = statusLabel(t, status);
  return <Badge tone={tone}>{label}</Badge>;
}

export function firstValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export function pageNumber(value: string | string[] | undefined): number {
  const parsed = Number(firstValue(value));
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

export function adminHref(
  path: string,
  searchParams: Record<string, string | string[] | undefined>,
  overrides: Record<string, string | number | undefined> = {},
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) params.append(key, item);
    } else {
      params.set(key, value);
    }
  }
  for (const [key, value] of Object.entries(overrides)) {
    params.delete(key);
    if (value !== undefined) params.set(key, String(value));
  }
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}

export function AdminPagination({
  path,
  searchParams,
  page,
  totalPages,
  t,
}: {
  path: string;
  searchParams: Record<string, string | string[] | undefined>;
  page: number;
  totalPages: number;
  t: AdminT;
}) {
  return (
    <Pagination
      page={page}
      totalPages={totalPages}
      buildHref={(next) => adminHref(path, searchParams, { page: next })}
      labels={{
        previous: t("pagination.previous"),
        next: t("pagination.next"),
        page: t("label.page"),
      }}
    />
  );
}

export function FilterForm({
  action,
  children,
  submitLabel,
  resetHref,
  resetLabel,
}: {
  action: string;
  children: ReactNode;
  submitLabel: string;
  resetHref: string;
  resetLabel: string;
}) {
  return (
    <form action={action} method="get" className="mb-4 rounded-xl border border-line bg-white p-4">
      <div className="flex flex-wrap items-end gap-3">{children}</div>
      <div className="mt-3 flex gap-2">
        <button
          type="submit"
          className="rounded-lg border border-petrol-800 bg-petrol-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-petrol-700"
        >
          {submitLabel}
        </button>
        <Link
          href={resetHref}
          className="rounded-lg border border-line px-3.5 py-2 text-xs font-semibold text-petrol-800 hover:bg-petrol-50"
        >
          {resetLabel}
        </Link>
      </div>
    </form>
  );
}

export function FilterField({
  htmlFor,
  label,
  children,
}: {
  htmlFor: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-[150px] flex-1">
      <label htmlFor={htmlFor} className="mb-1 block text-xs font-medium text-muted">
        {label}
      </label>
      {children}
    </div>
  );
}

export function TableEmpty({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-sand/60 px-6 py-10 text-center text-sm text-muted">
      {message}
    </div>
  );
}

export function QueuePill({ count, label }: { count: number; label: string }) {
  if (count === 0) return <Badge tone="neutral">{label}</Badge>;
  return <Badge tone="warning">{label}</Badge>;
}
