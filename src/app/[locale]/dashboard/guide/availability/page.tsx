import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslator, isLocale } from "@/lib/i18n";
import { requireGuide } from "@/lib/auth/guards";
import { prisma } from "@/lib/db";
import { formatDate, formatDateRange, todayUtc, toIsoDate } from "@/lib/dates";
import { buildMonthCalendar } from "@/lib/domain/availability";
import { busyAssignmentRanges } from "@/lib/queries/availability";
import { PageHeader } from "@/components/layout/site-chrome";
import { Alert, Badge, ButtonLink, Card, CardHeader, Input, Select } from "@/components/ui/primitives";
import { ActionForm, Field } from "@/components/ui/form";
import {
  addAvailabilityBlockAction,
  deleteAvailabilityBlockAction,
  removeAvailabilityRuleAction,
  setAvailabilityRuleAction,
} from "@/lib/actions/guide";
import type { Dict, Locale } from "@/lib/i18n";

type T = (key: keyof Dict) => string;

function monthMeta(raw: string | undefined) {
  const match = raw ? /^(\d{4})-(\d{2})$/.exec(raw) : null;
  const now = new Date();
  const year = match ? Number(match[1]) : now.getUTCFullYear();
  const month = match ? Number(match[2]) - 1 : now.getUTCMonth();
  const first = new Date(Date.UTC(year, month, 1));
  return { year, month, first };
}

function monthLabel(year: number, month: number, locale: Locale) {
  return new Intl.DateTimeFormat(locale === "tr" ? "tr-TR" : "en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month, 1)));
}

function weekdayLabels(locale: Locale): string[] {
  // Monday-first labels for the calendar header.
  const formatter = new Intl.DateTimeFormat(locale === "tr" ? "tr-TR" : "en-GB", { weekday: "short", timeZone: "UTC" });
  return [1, 2, 3, 4, 5, 6, 0].map((day) => formatter.format(new Date(Date.UTC(2024, 0, 7 + day))));
}

export default async function GuideAvailabilityPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getTranslator(locale);
  const user = await requireGuide(locale);
  const query = await searchParams;
  const rawMonth = Array.isArray(query.month) ? query.month[0] : query.month;

  const { year, month, first } = monthMeta(rawMonth);
  const monthEnd = new Date(Date.UTC(year, month + 1, 0));
  const today = todayUtc();

  const [profile, assignments] = await Promise.all([
    prisma.guideProfile.findUniqueOrThrow({
      where: { id: user.guideProfileId },
      include: {
        availabilityRules: { orderBy: { weekday: "asc" } },
        availability: { orderBy: { startDate: "asc" } },
      },
    }),
    prisma.assignment.findMany({
      where: {
        guideProfileId: user.guideProfileId,
        ...busyAssignmentRanges.where,
        endDate: { gte: first },
        startDate: { lte: monthEnd },
      },
      include: { agency: { select: { name: true } } },
      orderBy: { startDate: "asc" },
    }),
  ]);

  const rules = new Map(profile.availabilityRules.map((rule) => [rule.weekday, rule.type]));
  const cells = buildMonthCalendar({
    monthStart: first,
    assignments,
    blocks: profile.availability,
    rules: profile.availabilityRules,
  });

  const availableCount = profile.availability.filter((block) => block.type === "AVAILABLE").length;
  const unavailableCount = profile.availability.filter((block) => block.type === "UNAVAILABLE").length;
  const prevMonth = new Date(Date.UTC(year, month - 1, 1));
  const nextMonth = new Date(Date.UTC(year, month + 1, 1));
  const monthParam = (date: Date) => `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;

  const cellClass: Record<string, string> = {
    ASSIGNMENT: "bg-petrol-800 text-white border-petrol-800",
    UNAVAILABLE: "bg-rose-50 text-rose-900 border-rose-200",
    AVAILABLE: "bg-emerald-50 text-emerald-900 border-emerald-200",
    RULE_UNAVAILABLE: "bg-rose-50/50 text-rose-800 border-rose-100",
    RULE_AVAILABLE: "bg-emerald-50/50 text-emerald-800 border-emerald-100",
    UNKNOWN: "bg-white text-slate-600 border-line",
  };

  return (
    <>
      <PageHeader title={t("guide.availability.title")} description={t("guide.availability.subtitle")}>
        <ButtonLink href={`/${locale}/dashboard/guide/profile?step=availability`} variant="outline">
          {t("guide.profile.step.availability")}
        </ButtonLink>
      </PageHeader>

      <p className="mb-4 text-sm text-muted">
        {t("guide.availability.summary", { available: availableCount, unavailable: unavailableCount })}
      </p>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <CardHeader
            title={monthLabel(year, month, locale)}
            action={
              <div className="flex items-center gap-1">
                <Link
                  href={`/${locale}/dashboard/guide/availability?month=${monthParam(prevMonth)}`}
                  className="rounded-md border border-line px-2.5 py-1.5 text-xs font-medium text-petrol-800 hover:bg-sand"
                  aria-label={t("guide.availability.prevMonth")}
                >
                  ←
                </Link>
                <Link
                  href={`/${locale}/dashboard/guide/availability?month=${monthParam(today)}`}
                  className="rounded-md border border-line px-2.5 py-1.5 text-xs font-medium text-petrol-800 hover:bg-sand"
                >
                  {t("guide.availability.today")}
                </Link>
                <Link
                  href={`/${locale}/dashboard/guide/availability?month=${monthParam(nextMonth)}`}
                  className="rounded-md border border-line px-2.5 py-1.5 text-xs font-medium text-petrol-800 hover:bg-sand"
                  aria-label={t("guide.availability.nextMonth")}
                >
                  →
                </Link>
              </div>
            }
          />
          <div className="p-4">
            <div className="grid grid-cols-7 gap-1" role="grid" aria-label={t("guide.availability.calendar")}>
              {weekdayLabels(locale).map((label, index) => (
                <div
                  key={`${label}-${index}`}
                  role="columnheader"
                  className="px-1 py-1.5 text-center text-[0.6875rem] font-semibold uppercase tracking-wide text-muted"
                >
                  {label}
                </div>
              ))}
              {cells.map((cell, index) => {
                if (!cell.date) return <div key={`blank-${index}`} aria-hidden="true" />;
                const isToday = toIsoDate(cell.date) === toIsoDate(today);
                const statusText: Record<string, string> = {
                  ASSIGNMENT: t("guide.availability.assignmentOn"),
                  UNAVAILABLE: t("label.unavailable"),
                  AVAILABLE: t("label.available"),
                  RULE_UNAVAILABLE: t("label.unavailable"),
                  RULE_AVAILABLE: t("label.available"),
                  UNKNOWN: t("label.none"),
                };
                return (
                  <div
                    key={toIsoDate(cell.date)}
                    role="gridcell"
                    aria-label={`${formatDate(cell.date, locale)} — ${statusText[cell.status]}`}
                    className={`min-h-16 rounded-md border px-1.5 py-1 text-xs ${cellClass[cell.status]} ${
                      isToday ? "ring-2 ring-orange-400 ring-offset-1" : ""
                    }`}
                  >
                    <span className={`font-semibold ${cell.status === "ASSIGNMENT" ? "text-white" : ""}`}>
                      {cell.date.getUTCDate()}
                    </span>
                    {cell.status === "ASSIGNMENT" ? (
                      <span className="mt-1 block text-[0.625rem] leading-tight text-petrol-100">
                        {t("guide.availability.assignmentOn")}
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>

            <ul className="mt-4 flex flex-wrap gap-3 text-xs text-muted">
              <li className="flex items-center gap-1.5">
                <span aria-hidden="true" className="h-3 w-3 rounded border border-emerald-200 bg-emerald-50" />
                {t("guide.availability.legendAvailable")}
              </li>
              <li className="flex items-center gap-1.5">
                <span aria-hidden="true" className="h-3 w-3 rounded border border-rose-200 bg-rose-50" />
                {t("guide.availability.legendUnavailable")}
              </li>
              <li className="flex items-center gap-1.5">
                <span aria-hidden="true" className="h-3 w-3 rounded border border-petrol-800 bg-petrol-800" />
                {t("guide.availability.legendConfirmed")}
              </li>
              <li className="flex items-center gap-1.5">
                <span aria-hidden="true" className="h-3 w-3 rounded border border-line bg-white" />
                {t("label.none")}
              </li>
            </ul>
            <p className="mt-3 text-xs text-muted">{t("guide.availability.defaultState")}</p>
            <p className="mt-1 text-xs text-muted">{t("guide.availability.confirmedNotice")}</p>
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title={t("guide.availability.addBlock")} description={t("guide.availability.defaultState")} />
            <div className="p-5">
              <ActionForm
                action={addAvailabilityBlockAction}
                locale={locale}
                submitLabel={t("action.add")}
                resetOnSuccess
              >
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t("guide.availability.startDate")} name="startDate" required>
                    <Input id="startDate" name="startDate" type="date" required />
                  </Field>
                  <Field label={t("guide.availability.endDate")} name="endDate" required>
                    <Input id="endDate" name="endDate" type="date" required />
                  </Field>
                </div>
                <Field label={t("guide.availability.type")} name="type" required>
                  <Select id="type" name="type" defaultValue="UNAVAILABLE" required>
                    <option value="UNAVAILABLE">{t("label.unavailable")}</option>
                    <option value="AVAILABLE">{t("label.available")}</option>
                  </Select>
                </Field>
                <Field label={t("guide.availability.note")} name="note">
                  <Input id="note" name="note" maxLength={200} />
                </Field>
              </ActionForm>
            </div>
          </Card>

          <Card>
            <CardHeader title={t("guide.availability.rules")} description={t("guide.availability.ruleHelp")} />
            <div className="divide-y divide-line">
              {[1, 2, 3, 4, 5, 6, 0].map((weekday) => {
                const current = rules.get(weekday);
                return (
                  <div key={weekday} className="px-5 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-petrol-900">
                        {t(`guide.weekday.${weekday}` as never)}
                      </span>
                      {current ? (
                        <Badge tone={current === "AVAILABLE" ? "success" : "neutral"}>
                          {current === "AVAILABLE" ? t("label.available") : t("label.unavailable")}
                        </Badge>
                      ) : (
                        <Badge tone="neutral">{t("label.none")}</Badge>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <ActionForm
                        action={setAvailabilityRuleAction}
                        locale={locale}
                        hidden={{ weekday: String(weekday) }}
                        submitLabel={t("guide.availability.addRule")}
                        submitVariant="secondary"
                        submitSize="sm"
                        className="!space-y-2"
                      >
                        <Select
                          name="type"
                          defaultValue={current ?? "AVAILABLE"}
                          aria-label={`${t(`guide.weekday.${weekday}` as never)} — ${t("guide.availability.type")}`}
                          className="!w-auto min-w-36"
                        >
                          <option value="AVAILABLE">{t("label.available")}</option>
                          <option value="UNAVAILABLE">{t("label.unavailable")}</option>
                        </Select>
                      </ActionForm>
                      {current ? (
                        <ActionForm
                          action={removeAvailabilityRuleAction}
                          locale={locale}
                          hidden={{ weekday: String(weekday) }}
                          submitLabel={t("guide.availability.removeRule")}
                          submitVariant="secondary"
                          submitSize="sm"
                          className="!space-y-0"
                        >
                          <span className="hidden" />
                        </ActionForm>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
            {profile.availabilityRules.length === 0 ? (
              <p className="border-t border-line px-5 py-3 text-xs text-muted">{t("guide.availability.noRules")}</p>
            ) : null}
          </Card>
        </div>
      </div>

      <Card className="mt-5">
        <CardHeader title={t("guide.availability.upcomingBlocks")} />
        <div className="p-5">
          {profile.availability.length === 0 ? (
            <p className="text-sm text-muted">{t("guide.availability.noBlocks")}</p>
          ) : (
            <ul className="divide-y divide-line">
              {profile.availability.map((block) => (
                <li key={block.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-medium text-petrol-900">
                      {formatDateRange(block.startDate, block.endDate, locale)}
                    </p>
                    {block.note ? <p className="text-xs text-muted">{block.note}</p> : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={block.type === "AVAILABLE" ? "success" : "neutral"}>
                      {block.type === "AVAILABLE" ? t("label.available") : t("label.unavailable")}
                    </Badge>
                    <ActionForm
                      action={deleteAvailabilityBlockAction}
                      locale={locale}
                      hidden={{ blockId: block.id }}
                      submitLabel={t("guide.availability.deleteBlock")}
                      submitVariant="secondary"
                      submitSize="sm"
                      className="!space-y-0"
                    >
                      <span className="hidden" />
                    </ActionForm>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      <div className="mt-5">
        <Alert tone="info">{t("guide.availability.rulesHelp")}</Alert>
      </div>
    </>
  );
}
