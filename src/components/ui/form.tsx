"use client";

import {
  createContext,
  useContext,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useActionState } from "react";
import { buttonClasses, Alert } from "./primitives";

export type FormState = {
  ok?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
} | null;

export type FormAction = (prev: FormState, formData: FormData) => Promise<FormState>;

const FieldErrorContext = createContext<Record<string, string> | undefined>(undefined);

export function ActionForm({
  action,
  children,
  submitLabel,
  submitVariant = "primary",
  submitSize = "md",
  className = "",
  locale,
  hidden,
  extraActions,
  description,
  resetOnSuccess = false,
}: {
  action: FormAction;
  children?: ReactNode;
  submitLabel: string;
  submitVariant?: "primary" | "secondary" | "danger" | "dark";
  submitSize?: "sm" | "md" | "lg";
  className?: string;
  locale?: string;
  hidden?: Record<string, string>;
  extraActions?: ReactNode;
  description?: string;
  resetOnSuccess?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const formRef = useRef<HTMLFormElement>(null);
  const formId = useId();

  if (resetOnSuccess && state?.ok) {
    formRef.current?.reset();
  }

  return (
    <form
      ref={formRef}
      id={formId}
      action={formAction}
      className={`space-y-5 ${className}`}
      noValidate
    >
      {locale ? <input type="hidden" name="locale" value={locale} /> : null}
      {hidden
        ? Object.entries(hidden).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))
        : null}

      {state?.error ? (
        <Alert tone="danger" role="alert">
          {state.error}
        </Alert>
      ) : null}
      {state?.ok ? (
        <Alert tone="success" role="status">
          {state.ok}
        </Alert>
      ) : null}
      {description ? <p className="text-sm text-muted">{description}</p> : null}

      <FieldErrorContext.Provider value={state?.fieldErrors}>
        {children}
      </FieldErrorContext.Provider>

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          type="submit"
          disabled={pending}
          className={buttonClasses(submitVariant, submitSize)}
          aria-disabled={pending}
        >
          {pending ? (
            <span className="inline-flex items-center gap-2">
              <span
                className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white"
                aria-hidden="true"
              />
              {submitLabel}
            </span>
          ) : (
            submitLabel
          )}
        </button>
        {extraActions}
      </div>
    </form>
  );
}

export function Field({
  label,
  name,
  hint,
  required,
  children,
  className = "",
  inline = false,
}: {
  label: ReactNode;
  name: string;
  hint?: ReactNode;
  required?: boolean;
  children: ReactNode;
  className?: string;
  inline?: boolean;
}) {
  const errors = useContext(FieldErrorContext);
  const error = errors?.[name];
  return (
    <div className={className}>
      <div className={inline ? "flex items-center justify-between gap-3" : ""}>
        <label htmlFor={name} className="mb-1.5 block text-sm font-medium text-petrol-900">
          {label}
          {required ? (
            <span className="ml-1 text-orange-600" aria-hidden="true">
              *
            </span>
          ) : (
            <span className="ml-1.5 text-xs font-normal text-muted">(optional)</span>
          )}
        </label>
        {children}
      </div>
      {hint ? <p className="mt-1.5 text-xs leading-relaxed text-muted">{hint}</p> : null}
      {error ? (
        <p className="mt-1.5 text-xs font-medium text-red-700" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function Fieldset({
  legend,
  description,
  children,
}: {
  legend: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="rounded-xl border border-line p-4">
      <legend className="px-1 text-sm font-semibold text-petrol-900">{legend}</legend>
      {description ? <p className="mb-3 text-xs text-muted">{description}</p> : null}
      <div className="space-y-3">{children}</div>
    </fieldset>
  );
}

/** Destructive action guarded by a native confirmation dialog. */
export function ConfirmSubmit({
  label,
  title,
  description,
  confirmLabel,
  cancelLabel,
  variant = "danger",
  size = "sm",
}: {
  label: string;
  title: string;
  description?: string;
  confirmLabel: string;
  cancelLabel: string;
  variant?: "danger" | "outline" | "ghost";
  size?: "sm" | "md";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          ref.current?.showModal();
        }}
        className={buttonClasses(variant, size)}
      >
        {label}
      </button>
      <dialog
        ref={ref}
        onClose={() => setOpen(false)}
        className="max-w-sm rounded-xl border border-line p-0 shadow-[var(--shadow-raised)] backdrop:bg-petrol-950/40"
        aria-labelledby="confirm-title"
      >
        {open ? (
          <div className="p-5">
            <h2 id="confirm-title" className="text-base font-semibold text-petrol-900">
              {title}
            </h2>
            {description ? <p className="mt-2 text-sm text-muted">{description}</p> : null}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className={buttonClasses("outline", "sm")}
                onClick={() => ref.current?.close()}
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                className={buttonClasses("danger", "sm")}
                onClick={() => {
                  ref.current?.close();
                  (ref.current?.closest("form") as HTMLFormElement | null)?.requestSubmit();
                }}
              >
                {confirmLabel}
              </button>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}

/** Small helper for a collapsible section inside a form. */
export function Disclosure({
  summary,
  children,
  defaultOpen = false,
}: {
  summary: string;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  return (
    <details open={defaultOpen} className="rounded-lg border border-line bg-sand/40 px-4 py-3">
      <summary className="cursor-pointer text-sm font-medium text-petrol-900">{summary}</summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}
