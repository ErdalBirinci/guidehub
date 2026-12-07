import Link from "next/link";
import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  HTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

type Variant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "dark" | "onDark";
type Size = "sm" | "md" | "lg";

export function buttonClasses(variant: Variant = "primary", size: Size = "md", extra = ""): string {
  const base =
    "inline-flex items-center justify-center gap-2 font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 rounded-lg border focus-visible:outline-2 focus-visible:outline-offset-2";
  const sizes: Record<Size, string> = {
    sm: "px-3 py-1.5 text-[0.8125rem]",
    md: "px-4 py-2.5 text-sm",
    lg: "px-5 py-3 text-[0.9375rem]",
  };
  const variants: Record<Variant, string> = {
    primary:
      "bg-orange-500 text-white border-orange-500 hover:bg-orange-600 hover:border-orange-600 shadow-sm",
    secondary:
      "bg-petrol-800 text-white border-petrol-800 hover:bg-petrol-700 hover:border-petrol-700",
    outline:
      "bg-white text-petrol-800 border-line hover:border-petrol-300 hover:bg-petrol-50",
    ghost: "bg-transparent text-petrol-700 border-transparent hover:bg-petrol-50",
    danger: "bg-red-600 text-white border-red-600 hover:bg-red-700 hover:border-red-700",
    dark: "bg-petrol-950 text-white border-petrol-950 hover:bg-petrol-900",
    onDark: "bg-transparent text-white border-white/40 hover:bg-white/10 hover:border-white/60",
  };
  return `${base} ${sizes[size]} ${variants[variant]} ${extra}`.trim();
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return <button className={buttonClasses(variant, size, className)} {...props} />;
}

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  className,
  children,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
  variant?: Variant;
  size?: Size;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={buttonClasses(variant, size, className)} {...props}>
      {children}
    </Link>
  );
}

export function Card({ className = "", children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`rounded-xl border border-line bg-white shadow-[var(--shadow-card)] ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  description,
  action,
  level = 2,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  level?: 2 | 3 | 4;
}) {
  const Heading = (`h${level}` as "h2" | "h3" | "h4");
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
      <div>
        <Heading className="text-base font-semibold text-petrol-900">{title}</Heading>
        {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Badge({
  tone = "neutral",
  children,
  className = "",
}: {
  tone?: "neutral" | "success" | "warning" | "danger" | "info" | "orange" | "petrol";
  children: ReactNode;
  className?: string;
}) {
  const tones: Record<string, string> = {
    neutral: "bg-slate-100 text-slate-700 border-slate-200",
    success: "bg-emerald-50 text-emerald-800 border-emerald-200",
    warning: "bg-amber-50 text-amber-800 border-amber-200",
    danger: "bg-red-50 text-red-700 border-red-200",
    info: "bg-sky-50 text-sky-800 border-sky-200",
    orange: "bg-orange-50 text-orange-700 border-orange-200",
    petrol: "bg-petrol-50 text-petrol-800 border-petrol-200",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function Alert({
  tone = "info",
  title,
  children,
  role = "status",
}: {
  tone?: "info" | "success" | "warning" | "danger";
  title?: ReactNode;
  children?: ReactNode;
  role?: "status" | "alert";
}) {
  const tones: Record<string, { box: string; title: string }> = {
    info: { box: "bg-sky-50 border-sky-200 text-sky-900", title: "text-sky-900" },
    success: { box: "bg-emerald-50 border-emerald-200 text-emerald-900", title: "text-emerald-900" },
    warning: { box: "bg-amber-50 border-amber-200 text-amber-900", title: "text-amber-900" },
    danger: { box: "bg-red-50 border-red-200 text-red-900", title: "text-red-900" },
  };
  const style = tones[tone];
  return (
    <div role={role} className={`rounded-lg border px-4 py-3 text-sm ${style.box}`}>
      {title ? <p className={`mb-1 font-semibold ${style.title}`}>{title}</p> : null}
      {children ? <div className="[&_a]:underline [&_a]:underline-offset-2">{children}</div> : null}
    </div>
  );
}

export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-ink placeholder:text-slate-400 shadow-[inset_0_1px_2px_rgba(16,24,40,0.04)] focus:border-petrol-400 focus:ring-2 focus:ring-petrol-100 disabled:bg-slate-50 disabled:text-slate-500 ${className}`}
      {...props}
    />
  );
}

export function Select({ className = "", children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-ink focus:border-petrol-400 focus:ring-2 focus:ring-petrol-100 disabled:bg-slate-50 ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}

export function Textarea({ className = "", ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-ink placeholder:text-slate-400 focus:border-petrol-400 focus:ring-2 focus:ring-petrol-100 ${className}`}
      rows={4}
      {...props}
    />
  );
}

export function Checkbox({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type="checkbox"
      className={`h-4 w-4 rounded border-slate-300 text-petrol-700 accent-petrol-700 focus:ring-petrol-300 ${className}`}
      {...props}
    />
  );
}

export function StatCard({
  label,
  value,
  hint,
  href,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  href?: string;
  tone?: "default" | "dark" | "orange";
}) {
  const body = (
    <div
      className={`rounded-xl border p-4 ${
        tone === "dark"
          ? "border-petrol-800 bg-petrol-800 text-white"
          : tone === "orange"
            ? "border-orange-200 bg-orange-50"
            : "border-line bg-white"
      } ${href ? "transition-colors hover:border-petrol-300" : ""}`}
    >
      <p className={`text-xs font-medium uppercase tracking-wide ${tone === "dark" ? "text-petrol-200" : "text-muted"}`}>
        {label}
      </p>
      <p className={`mt-2 text-2xl font-semibold tracking-tight ${tone === "dark" ? "text-white" : "text-petrol-900"}`}>
        {value}
      </p>
      {hint ? (
        <p className={`mt-1 text-xs ${tone === "dark" ? "text-petrol-200" : "text-muted"}`}>{hint}</p>
      ) : null}
    </div>
  );
  return href ? <Link href={href} className="block rounded-xl">{body}</Link> : body;
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-sand/60 px-6 py-12 text-center">
      {icon ? <div className="mb-3 text-petrol-500">{icon}</div> : null}
      <p className="text-sm font-semibold text-petrol-900">{title}</p>
      {description ? <p className="mt-1 max-w-md text-sm text-muted">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Stars({ rating, count, size = "sm" }: { rating: number | null; count?: number; size?: "sm" | "md" }) {
  const value = rating ?? 0;
  const stars = [1, 2, 3, 4, 5];
  return (
    <span className="inline-flex items-center gap-1" aria-label={rating ? `${rating} out of 5` : "No rating"}>
      <span className={`flex ${size === "md" ? "text-base" : "text-[0.8125rem]"}`} aria-hidden="true">
        {stars.map((star) => (
          <span key={star} className={value >= star - 0.25 ? "text-orange-500" : "text-slate-300"}>
            ★
          </span>
        ))}
      </span>
      <span className="text-xs font-medium text-muted">
        {rating ? rating.toFixed(1) : "—"}
        {typeof count === "number" ? ` (${count})` : ""}
      </span>
    </span>
  );
}

export function Avatar({
  src,
  name,
  size = 48,
}: {
  src?: string | null;
  name: string;
  size?: number;
}) {
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  if (src) {
    return (
      // Uploaded files are served through an access-controlled route.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name}
        width={size}
        height={size}
        className="rounded-full object-cover"
        style={{ width: size, height: size }}
        loading="lazy"
      />
    );
  }
  return (
    <span
      className="flex items-center justify-center rounded-full bg-petrol-100 font-semibold text-petrol-800"
      style={{ width: size, height: size, fontSize: size / 2.8 }}
      aria-hidden="true"
    >
      {initials || "GH"}
    </span>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "left",
  tone = "light",
  level = 2,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: "left" | "center";
  tone?: "light" | "dark";
  level?: 2 | 3;
}) {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <div className={align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      {eyebrow ? (
        <p
          className={`text-xs font-semibold uppercase tracking-[0.14em] ${
            tone === "dark" ? "text-turquoise-300" : "text-petrol-500"
          }`}
        >
          {eyebrow}
        </p>
      ) : null}
      <Heading
        className={`mt-2 text-2xl font-semibold sm:text-3xl ${
          tone === "dark" ? "text-white" : "text-petrol-900"
        }`}
      >
        {title}
      </Heading>
      {description ? (
        <p className={`mt-3 text-[0.9375rem] leading-relaxed ${tone === "dark" ? "text-petrol-100" : "text-muted"}`}>
          {description}
        </p>
      ) : null}
    </div>
  );
}

export function Pagination({
  page,
  totalPages,
  buildHref,
  labels,
}: {
  page: number;
  totalPages: number;
  buildHref: (page: number) => string;
  labels: { previous: string; next: string; page: string };
}) {
  if (totalPages <= 1) return null;
  const pages = new Set<number>([1, totalPages, page - 1, page, page + 1]);
  const visible = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
  return (
    <nav className="flex flex-wrap items-center justify-between gap-3" aria-label="Pagination">
      <div className="text-xs text-muted">
        {labels.page
          .replace("{page}", String(page))
          .replace("{pages}", String(totalPages))}
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {page > 1 ? (
          <Link
            href={buildHref(page - 1)}
            className="rounded-md border border-line px-3 py-1.5 text-xs font-medium text-petrol-800 hover:bg-petrol-50"
            rel="prev"
          >
            {labels.previous}
          </Link>
        ) : null}
        {visible.map((p, index) => {
          const previous = visible[index - 1];
          const gap = previous !== undefined && p - previous > 1;
          return (
            <span key={p} className="flex items-center gap-1">
              {gap ? <span className="px-1 text-xs text-slate-400">…</span> : null}
              <Link
                href={buildHref(p)}
                aria-current={p === page ? "page" : undefined}
                className={`min-w-8 rounded-md border px-2.5 py-1.5 text-center text-xs font-medium ${
                  p === page
                    ? "border-petrol-800 bg-petrol-800 text-white"
                    : "border-line text-petrol-800 hover:bg-petrol-50"
                }`}
              >
                {p}
              </Link>
            </span>
          );
        })}
        {page < totalPages ? (
          <Link
            href={buildHref(page + 1)}
            className="rounded-md border border-line px-3 py-1.5 text-xs font-medium text-petrol-800 hover:bg-petrol-50"
            rel="next"
          >
            {labels.next}
          </Link>
        ) : null}
      </div>
    </nav>
  );
}

export function DefinitionList({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="divide-y divide-line">
      {items.map((item) => (
        <div key={item.label} className="flex items-start justify-between gap-6 py-2.5">
          <dt className="text-sm text-muted">{item.label}</dt>
          <dd className="text-right text-sm font-medium text-ink">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Table({ children, caption }: { children: ReactNode; caption?: string }) {
  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-left text-sm">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        {children}
      </table>
    </div>
  );
}

export function Th({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return (
    <th
      scope="col"
      className={`border-b border-line bg-sand/70 px-4 py-2.5 text-[0.6875rem] font-semibold uppercase tracking-wide text-muted ${className}`}
    >
      {children}
    </th>
  );
}

export function Td({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return <td className={`border-b border-line px-4 py-3 align-top text-sm text-ink ${className}`}>{children}</td>;
}
