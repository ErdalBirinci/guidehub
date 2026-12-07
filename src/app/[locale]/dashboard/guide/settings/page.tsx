import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale, localeNames } from "@/lib/i18n";
import { requireGuide } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { changePasswordAction } from "@/lib/actions/auth";
import {
  requestAccountDeletionAction,
  requestDataExportAction,
  saveNotificationPreferencesAction,
} from "@/lib/actions/guide";
import { PageHeader } from "@/components/layout/site-chrome";
import { statusLabel } from "@/lib/status";
import { Alert, Badge, Card, CardHeader, Checkbox, Input } from "@/components/ui/primitives";
import { ActionForm, Field } from "@/components/ui/form";

export default async function GuideSettingsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const user = await requireGuide(locale);

  const [record, ticket] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      include: { notificationPreference: true },
    }),
    prisma.supportTicket.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const prefs = record.notificationPreference;

  return (
    <>
      <PageHeader title={t("guide.settings.title")} description={t("guide.settings.subtitle")} />

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title={t("guide.settings.notifications")} description={t("guide.settings.emailHelp")} />
          <div className="p-5">
            <ActionForm action={saveNotificationPreferencesAction} locale={locale} submitLabel={t("action.saveChanges")}>
              <label htmlFor="emailEnabled" className="flex items-start gap-3 text-sm text-slate-700">
                <Checkbox
                  id="emailEnabled"
                  name="emailEnabled"
                  defaultChecked={prefs?.emailEnabled ?? true}
                  className="mt-0.5"
                />
                <span>
                  <span className="block font-medium text-petrol-900">{t("account.emailNotifications")}</span>
                  <span className="text-xs text-muted">{t("account.emailNotificationsHelp")}</span>
                </span>
              </label>
              <label htmlFor="marketingOptIn" className="flex items-start gap-3 text-sm text-slate-700">
                <Checkbox
                  id="marketingOptIn"
                  name="marketingOptIn"
                  defaultChecked={prefs?.marketingOptIn ?? false}
                  className="mt-0.5"
                />
                <span>
                  <span className="block font-medium text-petrol-900">{t("guide.settings.marketing")}</span>
                  <span className="text-xs text-muted">{t("account.marketingHelp")}</span>
                </span>
              </label>
            </ActionForm>
          </div>
        </Card>

        <Card>
          <CardHeader title={t("guide.settings.security")} />
          <div className="p-5">
            <ActionForm action={changePasswordAction} locale={locale} submitLabel={t("account.changePassword")}>
              <Field label={t("label.currentPassword")} name="currentPassword" required>
                <Input
                  id="currentPassword"
                  name="currentPassword"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("label.newPassword")} name="newPassword" required hint={t("auth.password.help")}>
                  <Input id="newPassword" name="newPassword" type="password" autoComplete="new-password" required minLength={10} />
                </Field>
                <Field label={t("label.confirmPassword")} name="confirmPassword" required>
                  <Input
                    id="confirmPassword"
                    name="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={10}
                  />
                </Field>
              </div>
            </ActionForm>
          </div>
        </Card>

        <Card>
          <CardHeader title={t("label.account")} />
          <div className="divide-y divide-line">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
              <span className="text-sm text-muted">{t("label.email")}</span>
              <span className="text-sm font-medium text-petrol-900">{record.email}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
              <span className="text-sm text-muted">{t("label.emailVerified")}</span>
              {record.emailVerifiedAt ? (
                <Badge tone="success">{t("guide.settings.emailVerified")}</Badge>
              ) : (
                <Link href={`/${locale}/verify-email`}>
                  <Badge tone="warning">{t("guide.settings.emailUnverified")}</Badge>
                </Link>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
              <span className="text-sm text-muted">{t("guide.settings.language")}</span>
              <span className="text-sm font-medium text-petrol-900">{localeNames[locale]}</span>
            </div>
            <div className="px-5 py-3">
              <p className="text-xs text-muted">{t("guide.settings.languageHelp")}</p>
              <Link
                href={`/${locale}/account`}
                className="mt-1 inline-block text-xs font-semibold text-petrol-700 underline underline-offset-2"
              >
                {t("account.settings")}
              </Link>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title={t("guide.settings.privacy")} description={t("guide.settings.exportHelp")} />
          <div className="space-y-4 p-5">
            <ActionForm
              action={requestDataExportAction}
              locale={locale}
              submitLabel={t("guide.settings.requestExport")}
              submitVariant="secondary"
            >
              <p className="text-xs text-muted">{t("guide.settings.exportHelp")}</p>
            </ActionForm>
            {ticket ? (
              <p className="text-xs text-muted">
                {ticket.subject} · {statusLabel(t, ticket.status).label}
              </p>
            ) : null}

            <div className="border-t border-line pt-4">
              <h3 className="text-sm font-semibold text-red-800">{t("account.deleteAccount")}</h3>
              <p className="mt-1 text-xs text-muted">{t("guide.settings.deleteHelp")}</p>
              <div className="mt-3">
                <ActionForm
                  action={requestAccountDeletionAction}
                  locale={locale}
                  submitLabel={t("action.submit")}
                  submitVariant="danger"
                >
                  <Field label={t("account.deleteConfirm")} name="confirm" required>
                    <Input id="confirm" name="confirm" placeholder="DELETE" autoComplete="off" required />
                  </Field>
                </ActionForm>
              </div>
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-5">
        <Alert tone="info">{t("account.deleteWarning")}</Alert>
      </div>
    </>
  );
}
