import "server-only";
import type { ZodError, ZodSchema } from "zod";
import { getTranslator, type Translator } from "@/lib/i18n";

export type FormState = {
  ok?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
} | null;

export function formString(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export function formStrings(formData: FormData, name: string): string[] {
  return formData
    .getAll(name)
    .filter((v): v is string => typeof v === "string" && v.length > 0);
}

export function formBool(formData: FormData, name: string): boolean {
  const value = formData.get(name);
  return value === "on" || value === "true" || value === "1";
}

export function formNumber(formData: FormData, name: string): number | null {
  const value = formData.get(name);
  if (typeof value !== "string" || value.trim() === "") return null;
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

export function translatorFrom(formData: FormData): Translator {
  return getTranslator(formString(formData, "locale") || "en");
}

export function zodToErrors(error: ZodError, t: Translator): FormState {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    if (!fieldErrors[key]) {
      fieldErrors[key] = t(issue.message as Parameters<Translator>[0]);
    }
  }
  return {
    error: Object.values(fieldErrors)[0] ?? t("error.invalidInput"),
    fieldErrors,
  };
}

/** Validate form data with a schema, returning either data or a translated state. */
export function validate<T>(
  schema: ZodSchema<T>,
  data: unknown,
  t: Translator,
): { success: true; data: T } | { success: false; state: FormState } {
  const result = schema.safeParse(data);
  if (!result.success) return { success: false, state: zodToErrors(result.error, t) };
  return { success: true, data: result.data };
}

/** Prevent open redirects through ?next= parameters. */
export function safeNextPath(next: string | null, fallback: string): string {
  if (!next) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  if (next.startsWith("/api/")) return fallback;
  return next;
}

/** Reject cross-origin mutations in route handlers. */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // same-origin form posts set referer instead
  try {
    const originHost = new URL(origin).host;
    const host = request.headers.get("host");
    return Boolean(host && originHost === host);
  } catch {
    return false;
  }
}
