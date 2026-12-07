# GuideHub — implementation conventions

These rules keep the application coherent. Read them before adding code.

## Stack

- Next.js 15 App Router, React 19, TypeScript strict mode, Tailwind CSS v4.
- Prisma 6 + PostgreSQL. Client singleton: `src/lib/db.ts`.
- Server Actions for every mutation. No client-side data fetching for business data.
- Zod schemas in `src/lib/validation.ts`.

## Routing

- Every page lives under `src/app/[locale]/...` where `locale` is `en` | `tr`.
- Public pages: `src/app/[locale]/(site)/...`
- Auth pages: `src/app/[locale]/(auth)/...`
- Dashboards: `src/app/[locale]/dashboard/{guide|agency|admin}/...`
- In Next 15 `params` and `searchParams` are Promises: `const { locale } = await params;`

## Authorization (server-side, always)

```ts
import { requireGuide, requireAgency, requireAdmin } from "@/lib/auth/guards";

const user = await requireGuide(locale);            // GUIDE only
const ctx = await requireAgency(locale, "OPERATIONS"); // role minimum enforced
const admin = await requireAdmin(locale);
```

Never trust hidden form fields for identity. Re-check ownership on every mutation:
`assertAgencyAccess(user.id, agencyId, "OWNER")`, or query with `where: { agencyId }`.

## Mutations

Server action signature used by the forms:

```ts
"use server";
export async function doThingAction(prev: FormState, formData: FormData): Promise<FormState> {
  const t = translatorFrom(formData);          // reads hidden `locale`
  const locale = resolveLocale(formString(formData, "locale"));
  const user = await requireGuide(locale);
  // validate -> authorize -> mutate -> audit -> notify -> revalidatePath -> return { ok }
  return { ok: t("toast.saved") };
}
```

- Return translated strings, not i18n keys, from actions (the form renders them directly).
- `fieldErrors` maps input names to translated messages.
- Call `revalidatePath()` for every affected route.
- Log security/commercial actions with `logAudit({...})`.
- Notify the other party with `notify({...})` (never block on failure).
- Throw nothing for user errors: return `{ error: t("...") }`.
- Guard transitions with the pure helpers in `src/lib/domain/lifecycle.ts`.
- Money: integer cents only. Parse with `parseEuroToCents` (returns `null` when invalid).

## Forms (client)

```tsx
<ActionForm action={saveAction} locale={locale} submitLabel={t("action.save")} hidden={{ id }}>
  <Field label={t("label.city")} name="cityId" required>
    <Select id="cityId" name="cityId" required>...</Select>
  </Field>
</ActionForm>
```

- `Field` reads `fieldErrors[name]` from context and renders the message.
- Every input needs `id={name}` so the label associates.
- Use `ConfirmSubmit` for destructive submit buttons inside an `ActionForm`.

## i18n

- Every user-facing string comes from the dictionary: `const t = getTranslator(locale)`.
- Add keys to **both** `src/lib/i18n/messages/en/<namespace>.ts` and
  `src/lib/i18n/messages/tr/<namespace>.ts` — the Turkish file is type-checked
  against the English one (`typeof enX`) and the build fails if a key is missing.
- Namespaces: `common`, `public`, `auth`, `guide`, `agency`, `admin`, `notify`.
- Long legal/marketing prose lives in `src/content/*` (also translated).

## Design system

- Colors: `petrol-*` (brand dark teal), `turquoise-*` (accent), `orange-*` (primary CTA),
  `sand` (soft background), `ink`, `muted`, `line` (borders).
- Components in `@/components/ui/primitives`:
  `Button`, `ButtonLink`, `Card`, `CardHeader`, `Badge`, `Alert`, `Input`, `Select`,
  `Textarea`, `Checkbox`, `StatCard`, `EmptyState`, `Stars`, `Avatar`, `SectionHeading`,
  `Pagination`, `DefinitionList`, `Table`, `Th`, `Td`.
- `PageHeader` (title/description/actions) lives in `@/components/layout/site-chrome`.
- Forms: `ActionForm`, `Field`, `Fieldset`, `ConfirmSubmit`, `Disclosure` from `@/components/ui/form`.
- Status labels: `statusLabel(t, status)` and `GUIDE_TYPE_KEYS` / `AGENCY_TYPE_KEYS` in `@/lib/status`.
- Do not add a UI library. Do not invent gradients or animation.

## Data access

- Queries that are reused belong in `src/lib/queries/*`. Keep page files focused.
- Always include `where` clauses that enforce ownership on list queries.
- Paginate lists (20 per page) with `skip`/`take` and render `Pagination`.
- Show `EmptyState` for empty lists; loading states come from `loading.tsx`.

## Do not touch

- `src/app/globals.css`, `src/components/ui/*`, `src/components/layout/*`,
  `src/lib/{db,auth,validation,files,email,notifications,audit,settings,money,dates}.ts`,
  `prisma/schema.prisma`, `middleware.ts`.
- If a shared primitive is genuinely missing, add a new file; do not restyle existing ones.
