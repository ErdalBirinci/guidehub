import type { Dict, Locale } from "@/lib/i18n";
import { createReviewAction } from "@/lib/actions/collaboration";
import { ActionForm, Field } from "@/components/ui/form";
import { Select, Textarea } from "@/components/ui/primitives";

type T = (key: keyof Dict, vars?: Record<string, string | number>) => string;

export function ReviewForm({
  locale,
  t,
  assignmentId,
  title,
}: {
  locale: Locale;
  t: T;
  assignmentId: string;
  title: string;
}) {
  const categories: { name: string; label: string }[] = [
    { name: "professionalism", label: t("guide.reviews.professionalism") },
    { name: "punctuality", label: t("guide.reviews.punctuality") },
    { name: "communication", label: t("guide.reviews.communication") },
    { name: "languageSkill", label: t("guide.reviews.language") },
    { name: "localKnowledge", label: t("guide.reviews.knowledge") },
    { name: "overall", label: t("guide.reviews.overall") },
  ];

  return (
    <details className="rounded-lg border border-line bg-sand/40 p-4">
      <summary className="cursor-pointer text-sm font-semibold text-petrol-900">{title}</summary>
      <div className="mt-4">
        <ActionForm action={createReviewAction} locale={locale} submitLabel={t("agency.reviews.write")} hidden={{ assignmentId }}>
          <p className="text-xs text-muted">{t("agency.reviews.editNote")}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {categories.map((category) => (
              <Field key={category.name} label={category.label} name={category.name} required>
                <Select id={category.name} name={category.name} defaultValue="5" required>
                  {[5, 4, 3, 2, 1].map((value) => (
                    <option key={value} value={value}>
                      {value} / 5
                    </option>
                  ))}
                </Select>
              </Field>
            ))}
          </div>
          <Field label={t("agency.reviews.comment")} name="comment">
            <Textarea id="comment" name="comment" rows={3} maxLength={2000} />
          </Field>
        </ActionForm>
      </div>
    </details>
  );
}
