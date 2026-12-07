import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireGuide } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { statusLabel } from "@/lib/status";
import { PageHeader } from "@/components/layout/site-chrome";
import { Alert, Badge, Card, CardHeader, EmptyState, Input, Select } from "@/components/ui/primitives";
import { ActionForm, ConfirmSubmit, Field } from "@/components/ui/form";
import { deleteDocumentFormAction, uploadDocumentAction } from "@/lib/actions/guide";
import type { Dict } from "@/lib/i18n";

type T = (key: keyof Dict) => string;

const DOCUMENT_TYPES = [
  "GUIDE_LICENSE",
  "PROFESSIONAL_ID",
  "CERTIFICATE",
  "EXPERIENCE_LETTER",
  "INSURANCE",
  "OTHER",
] as const;

export default async function GuideVerificationPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const query = await searchParams;
  const flash = Array.isArray(query.ok) ? query.ok[0] : query.ok;
  const errorFlash = Array.isArray(query.error) ? query.error[0] : query.error;
  const t = getTranslator(locale);
  const user = await requireGuide(locale);

  const profile = await prisma.guideProfile.findUniqueOrThrow({
    where: { id: user.guideProfileId },
    include: {
      documents: {
        include: { file: { select: { id: true, originalName: true, mimeType: true } } },
        orderBy: { createdAt: "desc" },
      },
      verifications: { orderBy: { createdAt: "desc" }, take: 10 },
    },
  });

  const status = statusLabel(t, profile.verificationStatus);
  const now = new Date();

  return (
    <>
      <PageHeader title={t("guide.verification.title")} description={t("guide.verification.subtitle")} />

      {flash === "deleted" ? (
        <div className="mb-4">
          <Alert tone="success">{t("guide.verification.documentDeleted")}</Alert>
        </div>
      ) : null}
      {errorFlash === "approved" ? (
        <div className="mb-4">
          <Alert tone="danger">{t("guide.verification.approvedCannotDelete")}</Alert>
        </div>
      ) : null}
      {errorFlash === "notFound" ? (
        <div className="mb-4">
          <Alert tone="danger">{t("error.notFound")}</Alert>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <Card>
            <CardHeader
              title={t("guide.verification.status")}
              action={<Badge tone={status.tone}>{status.label}</Badge>}
            />
            <div className="space-y-3 p-5 text-sm">
              {profile.verificationStatus === "PENDING" ? (
                <Alert tone="info">{t("guide.verification.pendingNotice")}</Alert>
              ) : null}
              {profile.verificationStatus === "APPROVED" ? (
                <Alert tone="success">{t("guide.verification.approvedNotice")}</Alert>
              ) : null}
              {["REJECTED", "ADDITIONAL_INFO_REQUIRED"].includes(profile.verificationStatus) ? (
                <Alert tone="warning">{t("guide.verification.rejectedNotice")}</Alert>
              ) : null}
              <p className="text-muted">{t("guide.verification.privateNotice")}</p>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                  {t("guide.verification.badges")}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {profile.badges.length === 0 ? (
                    <Badge tone="neutral">{t("label.none")}</Badge>
                  ) : (
                    profile.badges.map((badge) => (
                      <Badge key={badge} tone="success">
                        ✓ {badge.replaceAll("_", " ").toLowerCase()}
                      </Badge>
                    ))
                  )}
                </div>
                <p className="mt-2 text-xs text-muted">{t("guide.verification.badgeNote")}</p>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title={t("guide.verification.documents")} />
            <div className="p-5">
              {profile.documents.length === 0 ? (
                <EmptyState title={t("guide.verification.noDocuments")} description={t("guide.verification.uploadHelp")} />
              ) : (
                <ul className="space-y-3">
                  {profile.documents.map((document) => {
                    const documentStatus = statusLabel(t, document.status);
                    const expired = document.expiresAt ? document.expiresAt < now : false;
                    return (
                      <li key={document.id} className="rounded-lg border border-line bg-white p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-petrol-900">
                              {t(`guide.documentType.${document.type}` as never)}
                            </p>
                            <p className="mt-0.5 text-xs text-muted">
                              {document.file.originalName} ·{" "}
                              {t("guide.verification.uploadedOn", { date: formatDate(document.createdAt, locale) })}
                            </p>
                            <p className="mt-0.5 text-xs text-muted">
                              {t("guide.verification.issuedBy")}: {document.issuedBy ?? "—"} ·{" "}
                              {t("guide.verification.expiresAt")}:{" "}
                              {document.expiresAt ? formatDate(document.expiresAt, locale) : t("guide.verification.noExpiry")}
                            </p>
                          </div>
                          <Badge tone={expired ? "warning" : documentStatus.tone}>
                            {expired ? t("label.expired") : documentStatus.label}
                          </Badge>
                        </div>

                        {document.reviewNotes ? (
                          <div className="mt-2 rounded-md bg-sand px-3 py-2 text-xs text-slate-700">
                            <span className="font-semibold">{t("guide.verification.reviewNotes")}: </span>
                            {document.reviewNotes}
                          </div>
                        ) : null}
                        {expired ? (
                          <p className="mt-2 text-xs font-medium text-amber-700">
                            {t("guide.verification.expiredWarning")}
                          </p>
                        ) : null}

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <a
                            href={`/api/files/${document.fileId}`}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-md border border-line px-3 py-1.5 text-xs font-semibold text-petrol-800 hover:bg-sand"
                          >
                            {t("guide.verification.openFile")}
                          </a>
                          {document.status !== "APPROVED" ? (
                            <form action={deleteDocumentFormAction}>
                              <input type="hidden" name="locale" value={locale} />
                              <input type="hidden" name="documentId" value={document.id} />
                              <ConfirmSubmit
                                label={t("guide.verification.deleteDocument")}
                                title={t("guide.verification.deleteTitle")}
                                description={t("guide.verification.deleteConfirm")}
                                confirmLabel={t("action.delete")}
                                cancelLabel={t("action.cancel")}
                              />
                            </form>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title={t("guide.verification.upload")} description={t("guide.verification.uploadHelp")} />
            <div className="p-5">
              <ActionForm action={uploadDocumentAction} locale={locale} submitLabel={t("guide.verification.submit")}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t("guide.verification.documentType")} name="type" required>
                    <Select id="type" name="type" required defaultValue="GUIDE_LICENSE">
                      {DOCUMENT_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {t(`guide.documentType.${type}` as never)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label={t("guide.verification.issuedBy")} name="issuedBy">
                    <Input id="issuedBy" name="issuedBy" maxLength={160} />
                  </Field>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t("guide.verification.expiresAt")} name="expiresAt">
                    <Input id="expiresAt" name="expiresAt" type="date" />
                  </Field>
                  <Field
                    label={t("guide.verification.upload")}
                    name="file"
                    required
                    hint={t("guide.verification.uploadHelp")}
                  >
                    <input
                      id="file"
                      name="file"
                      type="file"
                      required
                      accept="application/pdf,image/jpeg,image/png"
                      className="block w-full rounded-lg border border-line bg-white px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-petrol-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-petrol-800"
                    />
                  </Field>
                </div>
              </ActionForm>
            </div>
          </Card>
        </div>

        <aside className="space-y-4">
          <Card>
            <CardHeader title={t("guide.verification.history")} />
            <div className="p-5">
              {profile.verifications.length === 0 ? (
                <p className="text-sm text-muted">{t("label.none")}</p>
              ) : (
                <ul className="space-y-3">
                  {profile.verifications.map((entry) => {
                    const entryStatus = statusLabel(t, entry.status);
                    return (
                      <li key={entry.id} className="border-b border-line pb-3 last:border-0 last:pb-0">
                        <div className="flex items-center justify-between gap-2">
                          <Badge tone={entryStatus.tone}>{entryStatus.label}</Badge>
                          <span className="text-xs text-muted">{formatDate(entry.createdAt, locale)}</span>
                        </div>
                        {entry.notes ? <p className="mt-1 text-xs text-muted">{entry.notes}</p> : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </Card>
          <Card>
            <CardHeader title={t("guide.verification.badgeNote")} />
            <div className="space-y-2 p-5 text-xs text-muted">
              <p>{t("guide.verification.privateNotice")}</p>
              <p>{t("guide.verification.pendingNotice")}</p>
            </div>
          </Card>
        </aside>
      </div>
    </>
  );
}
