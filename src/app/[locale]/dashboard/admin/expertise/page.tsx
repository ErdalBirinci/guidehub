import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, getTranslator } from "@/lib/i18n";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/layout/site-chrome";
import { Badge, Card, CardHeader, Input, Table, Td, Th } from "@/components/ui/primitives";
import { ActionForm, Field } from "@/components/ui/form";
import { createExpertiseAction, toggleExpertiseAction } from "@/lib/actions/admin";

export const metadata: Metadata = { title: "Expertise categories" };

export default async function AdminExpertisePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);

  const categories = await prisma.expertiseCategory.findMany({
    orderBy: [{ sortOrder: "asc" }, { nameEn: "asc" }],
    include: { _count: { select: { guideExpertise: true, jobExpertise: true } } },
  });

  return (
    <div>
      <PageHeader title={t("admin.expertise.title")} description={t("admin.expertise.subtitle")} />

      <div className="grid gap-4 lg:grid-cols-[1fr_1.8fr]">
        <Card>
          <CardHeader title={t("admin.expertise.add")} />
          <div className="p-5">
            <ActionForm action={createExpertiseAction} locale={locale} submitLabel={t("action.create")} submitSize="sm" resetOnSuccess>
              <Field label={t("admin.expertise.slug")} name="slug" required>
                <Input id="slug" name="slug" required maxLength={60} placeholder="culinary-walks" />
              </Field>
              <Field label={t("admin.destinations.nameEn")} name="nameEn" required>
                <Input id="nameEn" name="nameEn" required maxLength={80} placeholder="Culinary walks" />
              </Field>
              <Field label={t("admin.destinations.nameTr")} name="nameTr" required>
                <Input id="nameTr" name="nameTr" required maxLength={80} placeholder="Gastronomi yürüyüşleri" />
              </Field>
            </ActionForm>
          </div>
        </Card>

        <Card>
          <CardHeader title={t("admin.expertise.title")} />
          <Table caption={t("admin.expertise.title")}>
            <thead>
              <tr>
                <Th>{t("admin.destinations.nameEn")}</Th>
                <Th>{t("admin.expertise.slug")}</Th>
                <Th>{t("label.status")}</Th>
                <Th>{t("admin.common.actions")}</Th>
              </tr>
            </thead>
            <tbody>
              {categories.map((category) => (
                <tr key={category.id}>
                  <Td>
                    <span className="font-medium">{category.nameEn}</span>
                    <span className="block text-xs text-muted">{category.nameTr}</span>
                  </Td>
                  <Td className="text-xs">{category.slug}</Td>
                  <Td>
                    {category.isActive ? (
                      <Badge tone="success">{t("status.active")}</Badge>
                    ) : (
                      <Badge tone="neutral">{t("admin.expertise.inactive")}</Badge>
                    )}
                    <span className="ml-1 text-xs text-muted">
                      {category._count.guideExpertise + category._count.jobExpertise}
                    </span>
                  </Td>
                  <Td>
                    <ActionForm
                      action={toggleExpertiseAction}
                      locale={locale}
                      submitLabel={category.isActive ? t("admin.destinations.deactivate") : t("admin.destinations.activate")}
                      submitVariant="secondary"
                      submitSize="sm"
                      hidden={{ categoryId: category.id }}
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
