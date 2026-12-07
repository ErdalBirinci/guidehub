import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, getTranslator } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { signedFileUrl } from "@/lib/signed-url";
import { PageHeader } from "@/components/layout/site-chrome";
import { Alert, Badge, Card, CardHeader, EmptyState, Select, Table, Td, Textarea, Th } from "@/components/ui/primitives";
import { ActionForm, Field } from "@/components/ui/form";
import { reviewGuideDocumentAction } from "@/lib/actions/admin";
import { StateBadge } from "../_components";

export const metadata: Metadata = { title: "Guide verification" };

const BADGE_OPTIONS = [
  { value: "VERIFIED_PROFILE", key: "admin.verification.badgeVerifiedProfile" },
  { value: "LICENSED_GUIDE", key: "admin.verification.badgeLicensed" },
  { value: "LOCAL_EXPERT", key: "admin.verification.badgeLocalExpert" },
  { value: "TOUR_LEADER", key: "admin.verification.badgeTourLeader" },
] as const;

export default async function AdminVerificationPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);

  const [queue, expired, history] = await Promise.all([
    prisma.guideDocument.findMany({
      where: { status: { in: ["PENDING", "ADDITIONAL_INFO_REQUIRED"] } },
      orderBy: { createdAt: "asc" },
      include: {
        file: true,
        guideProfile: {
          include: {
            baseCity: true,
            user: { select: { email: true, emailVerifiedAt: true } },
            languages: { include: { language: true } },
          },
        },
      },
    }),
    prisma.guideDocument.findMany({
      where: { expiresAt: { lt: new Date() }, status: { not: "EXPIRED" } },
      orderBy: { expiresAt: "asc" },
      take: 20,
      include: { guideProfile: { select: { id: true, displayName: true } } },
    }),
    prisma.guideVerification.findMany({
      orderBy: { createdAt: "desc" },
      take: 12,
      include: {
        guideProfile: { select: { id: true, displayName: true } },
        reviewer: { select: { firstName: true, lastName: true } },
      },
    }),
  ]);

  return (
    <div>
      <PageHeader
        title={t("admin.verification.title")}
        description={t("admin.verification.subtitle")}
      />

      <Alert tone="info">{t("admin.verification.badgeNote")}</Alert>

      <p className="mt-3 text-sm text-muted">{t("admin.verification.queueCount", { count: queue.length })}</p>

      <div className="mt-4 space-y-4">
        {queue.length === 0 ? (
          <EmptyState title={t("admin.verification.empty")} description={t("admin.overview.allClear")} />
        ) : (
          queue.map((document) => {
            const guide = document.guideProfile;
            return (
              <Card key={document.id}>
                <CardHeader
                  title={`${guide.displayName} — ${document.type.replaceAll("_", " ").toLowerCase()}`}
                  description={guide.baseCity ? `${guide.baseCity.nameEn}` : undefined}
                  action={<StateBadge t={t} status={document.status} />}
                />
                <div className="grid gap-4 p-5 lg:grid-cols-3">
                  <div className="lg:col-span-2">
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                      <dt className="text-muted">{t("admin.verification.guide")}</dt>
                      <dd className="font-medium">
                        <Link
                          href={`/${locale}/dashboard/admin/users/${guide.userId}`}
                          className="text-petrol-800 hover:underline"
                        >
                          {guide.displayName}
                        </Link>
                        <span className="block text-xs font-normal text-muted">{guide.user.email}</span>
                      </dd>
                      <dt className="text-muted">{t("admin.verification.issuer")}</dt>
                      <dd>{document.issuedBy ?? "—"}</dd>
                      <dt className="text-muted">{t("admin.verification.expiry")}</dt>
                      <dd>{document.expiresAt ? formatDate(document.expiresAt, locale) : t("admin.verification.noExpiry")}</dd>
                      <dt className="text-muted">{t("admin.verification.submitted")}</dt>
                      <dd>{formatDate(document.createdAt, locale)}</dd>
                      <dt className="text-muted">{t("label.languages")}</dt>
                      <dd>{guide.languages.map((language) => language.language.nameNative).join(" · ") || "—"}</dd>
                      <dt className="text-muted">{t("guide.verification.status")}</dt>
                      <dd>
                        <StateBadge t={t} status={guide.verificationStatus} />
                      </dd>
                      <dt className="text-muted">{t("admin.users.verified")}</dt>
                      <dd>
                        {guide.user.emailVerifiedAt ? (
                          <Badge tone="success">{t("common.yes")}</Badge>
                        ) : (
                          <Badge tone="warning">{t("common.no")}</Badge>
                        )}
                      </dd>
                    </dl>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <a
                        href={signedFileUrl(document.fileId, 300)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 rounded-lg border border-petrol-800 bg-petrol-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-petrol-700"
                      >
                        {t("admin.verification.openDocument")} ({document.file.originalName})
                      </a>
                      <span className="text-xs text-muted">
                        {Math.round(document.file.sizeBytes / 1024)} KB · {document.file.mimeType}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-muted">{t("guide.verification.privateNotice")}</p>
                  </div>

                  <div className="rounded-lg border border-line bg-sand/50 p-4">
                    <ActionForm
                      action={reviewGuideDocumentAction}
                      locale={locale}
                      submitLabel={t("action.confirm")}
                      submitVariant="secondary"
                      submitSize="sm"
                      hidden={{ documentId: document.id, guideProfileId: guide.id }}
                    >
                      <Field label={t("admin.verification.decision")} name="decision" required>
                        <Select id="decision" name="decision" defaultValue="APPROVE" required>
                          <option value="APPROVE">{t("admin.verification.approve")}</option>
                          <option value="REJECT">{t("admin.verification.reject")}</option>
                          <option value="REQUEST_INFO">{t("admin.verification.requestInfo")}</option>
                        </Select>
                      </Field>
                      <Field label={t("admin.verification.badge")} name="badge" hint={t("admin.verification.badgeNote")}>
                        <Select id="badge" name="badge" defaultValue="VERIFIED_PROFILE">
                          {BADGE_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {t(option.key)}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field
                        label={t("admin.verification.notes")}
                        name="notes"
                        hint={t("admin.verification.requiresNote")}
                      >
                        <Textarea id="notes" name="notes" rows={3} maxLength={1000} />
                      </Field>
                      <Field label={t("admin.verification.internalNotes")} name="internalNotes" hint={t("admin.verification.internalNoteHelp")}>
                        <Textarea id="internalNotes" name="internalNotes" rows={2} maxLength={1000} />
                      </Field>
                    </ActionForm>
                  </div>
                </div>
              </Card>
            );
          })
        )}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={t("admin.verification.expiredDocs")} />
          {expired.length === 0 ? (
            <p className="px-5 py-4 text-sm text-muted">{t("admin.overview.allClear")}</p>
          ) : (
            <Table caption={t("admin.verification.expiredDocs")}>
              <thead>
                <tr>
                  <Th>{t("admin.verification.guide")}</Th>
                  <Th>{t("admin.verification.type")}</Th>
                  <Th>{t("admin.verification.expiry")}</Th>
                </tr>
              </thead>
              <tbody>
                {expired.map((document) => (
                  <tr key={document.id}>
                    <Td>{document.guideProfile.displayName}</Td>
                    <Td>{document.type.replaceAll("_", " ").toLowerCase()}</Td>
                    <Td>
                      <Badge tone="danger">{document.expiresAt ? formatDate(document.expiresAt, locale) : "—"}</Badge>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          <p className="border-t border-line px-5 py-3 text-xs text-muted">{t("guide.verification.expiredWarning")}</p>
        </Card>

        <Card>
          <CardHeader title={t("admin.verification.history")} />
          {history.length === 0 ? (
            <p className="px-5 py-4 text-sm text-muted">{t("admin.overview.allClear")}</p>
          ) : (
            <ul className="divide-y divide-line">
              {history.map((entry) => (
                <li key={entry.id} className="px-5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-petrol-900">{entry.guideProfile.displayName}</span>
                    <StateBadge t={t} status={entry.status} />
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {entry.reviewer
                      ? t("admin.verification.reviewedBy", {
                          name: `${entry.reviewer.firstName} ${entry.reviewer.lastName}`,
                          date: formatDate(entry.createdAt, locale),
                        })
                      : formatDate(entry.createdAt, locale)}
                    {entry.badge ? ` · ${entry.badge.replaceAll("_", " ").toLowerCase()}` : ""}
                  </p>
                  {entry.notes ? <p className="mt-1 text-xs text-slate-600">{entry.notes}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
