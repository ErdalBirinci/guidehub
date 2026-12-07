import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { changePasswordAction } from "@/lib/actions/auth";
import {
  requestAccountDeletionAction,
  requestDataExportAction,
  updateNotificationPreferencesAction,
} from "@/lib/actions/collaboration";
import { ActionForm, Field } from "@/components/ui/form";
import { Alert, Card, CardHeader, Checkbox, Input } from "@/components/ui/primitives";

export const metadata = { title: "Account settings" };

export default async function AccountPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/login?next=/${locale}/account`);
  const t = getTranslator(locale);

  const [profile, prefs] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id } }),
    prisma.notificationPreference.findUnique({ where: { userId: user.id } }),
  ]);

  return (
    <div className="container-page max-w-3xl py-10">
      <h1 className="text-2xl font-semibold text-petrol-900">{t("account.settings")}</h1>
      <p className="mt-1 text-sm text-muted">
        {user.fullName} · {user.email}
      </p>

      <div className="mt-6 space-y-6">
        <Card>
          <CardHeader title={t("account.notifications")} description={t("account.emailNotificationsHelp")} />
          <div className="p-5">
            <ActionForm action={updateNotificationPreferencesAction} locale={locale} submitLabel={t("action.saveChanges")}>
              <label className="flex items-start gap-3 text-sm text-slate-700">
                <Checkbox name="emailEnabled" defaultChecked={prefs?.emailEnabled ?? true} className="mt-0.5" />
                <span>
                  <span className="font-medium text-petrol-900">{t("account.emailNotifications")}</span>
                  <span className="mt-0.5 block text-xs text-muted">{t("account.emailNotificationsHelp")}</span>
                </span>
              </label>
              <label className="flex items-start gap-3 text-sm text-slate-700">
                <Checkbox name="marketingOptIn" defaultChecked={prefs?.marketingOptIn ?? false} className="mt-0.5" />
                <span>
                  <span className="font-medium text-petrol-900">{t("account.marketing")}</span>
                  <span className="mt-0.5 block text-xs text-muted">{t("account.marketingHelp")}</span>
                </span>
              </label>
            </ActionForm>
          </div>
        </Card>

        <Card>
          <CardHeader title={t("account.changePassword")} description={t("auth.password.help")} />
          <div className="p-5">
            <ActionForm action={changePasswordAction} locale={locale} submitLabel={t("account.changePassword")}>
              <Field label={t("label.currentPassword")} name="currentPassword" required>
                <Input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("label.newPassword")} name="newPassword" required>
                  <Input id="newPassword" name="newPassword" type="password" autoComplete="new-password" minLength={10} required />
                </Field>
                <Field label={t("label.confirmPassword")} name="confirmPassword" required>
                  <Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" minLength={10} required />
                </Field>
              </div>
            </ActionForm>
          </div>
        </Card>

        <Card>
          <CardHeader title={t("label.language")} description={t("language.select")} />
          <div className="p-5">
            <p className="text-sm text-muted">
              {t("account.settings")}: <span className="font-medium text-petrol-900">{profile?.locale === "tr" ? "Türkçe" : "English"}</span>
            </p>
            <div className="mt-3 flex gap-3 text-sm">
              <Link href={`/en/account`} className="font-medium text-petrol-700 underline">English</Link>
              <Link href={`/tr/account`} className="font-medium text-petrol-700 underline">Türkçe</Link>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title={t("footer.gdpr")} description={t("account.deleteWarning")} />
          <div className="space-y-5 p-5">
            <div>
              <h3 className="text-sm font-semibold text-petrol-900">{t("agency.settings.exportData")}</h3>
              <p className="mt-1 text-xs text-muted">{t("agency.settings.exportHelp")}</p>
              <div className="mt-3">
                <ActionForm action={requestDataExportAction} locale={locale} submitLabel={t("agency.settings.exportData")} submitVariant="secondary" submitSize="sm" />
              </div>
            </div>

            <div className="border-t border-line pt-5">
              <h3 className="text-sm font-semibold text-red-800">{t("account.deleteAccount")}</h3>
              <p className="mt-1 text-xs text-muted">{t("account.deleteWarning")}</p>
              <div className="mt-3">
                <ActionForm action={requestAccountDeletionAction} locale={locale} submitLabel={t("account.deleteAccount")} submitVariant="danger" submitSize="sm">
                  <Field label={t("account.deleteConfirm")} name="confirmation" required>
                    <Input id="confirmation" name="confirmation" placeholder="DELETE" required />
                  </Field>
                </ActionForm>
              </div>
            </div>
          </div>
        </Card>

        <Alert tone="info">{t("footer.demoNotice")}</Alert>
      </div>
    </div>
  );
}
