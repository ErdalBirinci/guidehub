import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireAgency } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { requestAgencyClosureAction, updateNotificationPreferencesAction } from "@/lib/actions/agency";
import { statusLabel } from "@/lib/status";
import { PageHeader } from "@/components/layout/site-chrome";
import {
  Badge,
  Card,
  CardHeader,
  Checkbox,
  DefinitionList,
  Textarea,
} from "@/components/ui/primitives";
import { ActionForm, Field } from "@/components/ui/form";

export default async function AgencySettingsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const ctx = await requireAgency(locale);

  const [preferences, agency] = await Promise.all([
    prisma.notificationPreference.findUnique({ where: { userId: ctx.user.id } }),
    prisma.agency.findUnique({
      where: { id: ctx.agencyId },
      select: { verificationStatus: true, slug: true },
    }),
  ]);
  if (!agency) notFound();

  const isOwner = ctx.role === "OWNER";
  const verification = statusLabel(t, agency.verificationStatus);

  return (
    <div className="space-y-6">
      <PageHeader title={t("agency.settings.title")} description={t("agency.settings.subtitle")} />

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title={t("agency.settings.notifications")} />
          <div className="px-5 py-4">
            <ActionForm
              action={updateNotificationPreferencesAction}
              locale={locale}
              submitLabel={t("action.saveChanges")}
              submitSize="sm"
            >
              <label className="flex items-start gap-3 rounded-lg border border-line px-4 py-3">
                <Checkbox
                  name="emailEnabled"
                  defaultChecked={preferences?.emailEnabled ?? true}
                  className="mt-0.5"
                />
                <span>
                  <span className="block text-sm font-medium text-petrol-900">
                    {t("agency.settings.notifications")}
                  </span>
                  <span className="block text-xs text-muted">{t("agency.settings.notificationsHelp")}</span>
                </span>
              </label>

              <label className="flex items-start gap-3 rounded-lg border border-line px-4 py-3">
                <Checkbox
                  name="marketingOptIn"
                  defaultChecked={preferences?.marketingOptIn ?? false}
                  className="mt-0.5"
                />
                <span>
                  <span className="block text-sm font-medium text-petrol-900">
                    {t("agency.settings.marketing")}
                  </span>
                  <span className="block text-xs text-muted">{t("agency.settings.marketingHelp")}</span>
                </span>
              </label>
            </ActionForm>
          </div>
        </Card>

        <Card>
          <CardHeader title={t("agency.settings.yourAccount")} />
          <div className="px-5 py-4">
            <DefinitionList
              items={[
                { label: t("label.email"), value: ctx.user.email },
                { label: t("label.role"), value: t("agency.team.roles." + ctx.role.toLowerCase() as never) },
                { label: t("label.company"), value: ctx.agencyName },
                { label: t("agency.company.verificationStatus"), value: <Badge tone={verification.tone}>{verification.label}</Badge> },
              ]}
            />
            <div className="mt-4 flex flex-wrap gap-3 text-xs">
              <Link href={`/${locale}/account`} className="font-semibold text-petrol-700 hover:underline">
                {t("account.settings")}
              </Link>
              <Link
                href={`/${locale}/dashboard/agency/company`}
                className="font-semibold text-petrol-700 hover:underline"
              >
                {t("agency.company.title")}
              </Link>
              <Link
                href={`/${locale}/legal/privacy`}
                className="font-semibold text-petrol-700 hover:underline"
              >
                {t("footer.privacy")}
              </Link>
            </div>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title={t("agency.settings.exportTitle")} description={t("agency.settings.exportNote")} />
        <div className="px-5 py-4">
          <a
            href="/api/agency/export"
            download
            className="inline-flex items-center gap-2 rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-semibold text-petrol-800 hover:border-petrol-300 hover:bg-petrol-50"
          >
            {t("agency.settings.exportData")}
          </a>
        </div>
      </Card>

      <Card className="border-red-200">
        <CardHeader title={t("agency.settings.dangerZone")} description={t("agency.settings.deleteNote")} />
        <div className="px-5 py-4">
          {isOwner ? (
            <ActionForm
              action={requestAgencyClosureAction}
              locale={locale}
              submitLabel={t("agency.settings.closureConfirm")}
              submitVariant="danger"
              submitSize="sm"
              className="max-w-xl"
            >
              <Field
                label={t("agency.settings.closureReason")}
                name="reason"
                required
                hint={env.isProduction ? t("agency.settings.deleteNote") : undefined}
              >
                <Textarea id="reason" name="reason" rows={3} minLength={20} maxLength={2000} required />
              </Field>
            </ActionForm>
          ) : (
            <p className="text-sm text-muted">{t("agency.settings.onlyOwner")}</p>
          )}
        </div>
      </Card>
    </div>
  );
}
