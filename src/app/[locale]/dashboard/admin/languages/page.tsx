import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, getTranslator } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/layout/site-chrome";
import { Badge, Card, CardHeader, Input, Table, Td, Th } from "@/components/ui/primitives";
import { ActionForm, Field } from "@/components/ui/form";
import { createLanguageAction, toggleLanguageAction } from "@/lib/actions/admin";

export const metadata: Metadata = { title: "Languages" };

export default async function AdminLanguagesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);

  const languages = await prisma.language.findMany({
    orderBy: [{ sortOrder: "asc" }, { nameEn: "asc" }],
    include: { _count: { select: { guideLanguages: true, jobLanguages: true } } },
  });

  return (
    <div>
      <PageHeader title={t("admin.languages.title")} description={t("admin.languages.subtitle")} />

      <div className="grid gap-4 lg:grid-cols-[1fr_1.8fr]">
        <Card>
          <CardHeader title={t("admin.languages.add")} />
          <div className="p-5">
            <ActionForm action={createLanguageAction} locale={locale} submitLabel={t("action.create")} submitSize="sm" resetOnSuccess>
              <Field label={t("admin.languages.code")} name="code" required>
                <Input id="code" name="code" required maxLength={8} placeholder="fi" />
              </Field>
              <Field label={t("admin.languages.native")} name="nameNative" required>
                <Input id="nameNative" name="nameNative" required maxLength={60} placeholder="Suomi" />
              </Field>
              <Field label={t("admin.destinations.nameEn")} name="nameEn" required>
                <Input id="nameEn" name="nameEn" required maxLength={60} placeholder="Finnish" />
              </Field>
              <Field label={t("admin.destinations.nameTr")} name="nameTr" required>
                <Input id="nameTr" name="nameTr" required maxLength={60} placeholder="Fince" />
              </Field>
            </ActionForm>
          </div>
        </Card>

        <Card>
          <CardHeader title={t("admin.languages.title")} description={t("admin.languages.subtitle")} />
          <Table caption={t("admin.languages.title")}>
            <thead>
              <tr>
                <Th>{t("admin.languages.native")}</Th>
                <Th>{t("admin.languages.code")}</Th>
                <Th>EN / TR</Th>
                <Th>{t("label.status")}</Th>
                <Th>{t("admin.common.actions")}</Th>
              </tr>
            </thead>
            <tbody>
              {languages.map((language) => (
                <tr key={language.code}>
                  <Td className="font-medium">{language.nameNative}</Td>
                  <Td className="text-xs">{language.code}</Td>
                  <Td className="text-xs text-muted">
                    {language.nameEn} / {language.nameTr}
                  </Td>
                  <Td>
                    {language.isActive ? (
                      <Badge tone="success">{t("status.active")}</Badge>
                    ) : (
                      <Badge tone="neutral">{t("admin.languages.inactive")}</Badge>
                    )}
                    <span className="ml-1 text-xs text-muted">
                      {language._count.guideLanguages + language._count.jobLanguages}
                    </span>
                  </Td>
                  <Td>
                    <ActionForm
                      action={toggleLanguageAction}
                      locale={locale}
                      submitLabel={language.isActive ? t("admin.destinations.deactivate") : t("admin.destinations.activate")}
                      submitVariant="secondary"
                      submitSize="sm"
                      hidden={{ code: language.code }}
                      className="space-y-0"
                    >
                      <span className="sr-only">{t("admin.destinations.deactivate")}</span>
                    </ActionForm>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      </div>
    </div>
  );
}
