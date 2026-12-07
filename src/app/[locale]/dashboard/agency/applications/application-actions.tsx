import Link from "next/link";
import type { Dict, Locale } from "@/lib/i18n";
import { decideApplicationAction } from "@/lib/actions/listings";
import { Badge, Select, Input } from "@/components/ui/primitives";
import { ActionForm, Field } from "@/components/ui/form";
import { statusLabel } from "@/lib/status";

type T = (key: keyof Dict) => string;

export function ApplicationActions({
  applicationId,
  locale,
  t,
  status,
  deadlinePassed,
  anotherAccepted,
}: {
  applicationId: string;
  locale: Locale;
  t: T;
  status: string;
  deadlinePassed: boolean;
  anotherAccepted: boolean;
}) {
  if (status === "ACCEPTED") {
    return (
      <div className="space-y-1.5">
        <Badge tone="success">{statusLabel(t, status).label}</Badge>
        <Link
          href={`/${locale}/dashboard/agency/offers/new?applicationId=${applicationId}`}
          className="block text-[0.6875rem] font-semibold text-orange-700 hover:underline"
        >
          {t("agency.applications.sendOffer")}
        </Link>
      </div>
    );
  }

  if (status === "REJECTED" || status === "WITHDRAWN") {
    return <Badge tone="neutral">{statusLabel(t, status).label}</Badge>;
  }

  return (
    <ActionForm
      action={decideApplicationAction}
      locale={locale}
      submitLabel={t("action.save")}
      submitSize="sm"
      hidden={{ applicationId }}
      className="min-w-[220px] space-y-3"
    >
      <Field label={t("action.manage")} name="decision">
        <Select id="decision" name="decision" defaultValue="shortlist" className="py-1.5 text-xs">
          <option value="shortlist">{t("agency.applications.shortlist")}</option>
          <option value="accept" disabled={deadlinePassed || anotherAccepted}>
            {t("agency.applications.accept")}
          </option>
          <option value="reject">{t("agency.applications.reject")}</option>
        </Select>
      </Field>
      <Field label={t("agency.applications.decisionNote")} name="decisionNote">
        <Input id="decisionNote" name="decisionNote" maxLength={500} className="py-1.5 text-xs" />
      </Field>
      {deadlinePassed ? (
        <p className="text-[0.6875rem] text-amber-700">{t("agency.applications.deadlinePassed")}</p>
      ) : null}
      {anotherAccepted ? (
        <p className="text-[0.6875rem] text-amber-700">{t("agency.applications.anotherAccepted")}</p>
      ) : null}
    </ActionForm>
  );
}
