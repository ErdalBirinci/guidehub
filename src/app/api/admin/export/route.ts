import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";

/** CSV export for administrators. Never includes password hashes or tokens. */
function toCsv(rows: Record<string, string | number | null>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const escape = (value: string | number | null | undefined) => {
    const text = value === null || value === undefined ? "" : String(value);
    if (/[",\n\r]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
    return text;
  };
  return [
    headers.join(","),
    ...rows.map((row) => headers.map((header) => escape(row[header])).join(",")),
  ].join("\r\n");
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const type = new URL(request.url).searchParams.get("type") ?? "users";
  let rows: Record<string, string | number | null>[] = [];

  switch (type) {
    case "users": {
      const users = await prisma.user.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: "desc" },
        take: 5000,
        select: {
          id: true,
          email: true,
          role: true,
          status: true,
          firstName: true,
          lastName: true,
          locale: true,
          emailVerifiedAt: true,
          lastLoginAt: true,
          createdAt: true,
        },
      });
      rows = users.map((row) => ({
        id: row.id,
        email: row.email,
        role: row.role,
        status: row.status,
        first_name: row.firstName,
        last_name: row.lastName,
        locale: row.locale,
        email_verified_at: row.emailVerifiedAt?.toISOString() ?? "",
        last_login_at: row.lastLoginAt?.toISOString() ?? "",
        created_at: row.createdAt.toISOString(),
      }));
      break;
    }
    case "audit": {
      const entries = await prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 5000 });
      rows = entries.map((entry) => ({
        id: entry.id,
        actor_id: entry.actorId ?? "",
        action: entry.action,
        entity_type: entry.entityType,
        entity_id: entry.entityId ?? "",
        created_at: entry.createdAt.toISOString(),
      }));
      break;
    }
    case "commissions": {
      const entries = await prisma.commissionLedgerEntry.findMany({
        orderBy: { createdAt: "desc" },
        take: 5000,
      });
      const agencies = await prisma.agency.findMany({
        where: { id: { in: entries.map((entry) => entry.agencyId) } },
        select: { id: true, name: true },
      });
      const agencyById = new Map(agencies.map((agency) => [agency.id, agency.name]));
      rows = entries.map((entry) => ({
        id: entry.id,
        assignment_id: entry.assignmentId,
        agency: agencyById.get(entry.agencyId) ?? "",
        gross_cents: entry.grossAmountCents,
        base_cents: entry.baseAmountCents,
        rate_bp: entry.rateBp,
        commission_cents: entry.commissionCents,
        currency: entry.currency,
        agency_plan: entry.agencyPlanCode,
        status: entry.status,
        invoice_reference: entry.invoiceReference ?? "",
        created_at: entry.createdAt.toISOString(),
      }));
      break;
    }
    case "applications": {
      const applications = await prisma.application.findMany({
        orderBy: { createdAt: "desc" },
        take: 5000,
        include: {
          listing: { select: { title: true, agency: { select: { name: true } } } },
          guideProfile: { select: { displayName: true } },
        },
      });
      rows = applications.map((application) => ({
        id: application.id,
        listing: application.listing.title,
        agency: application.listing.agency.name,
        guide: application.guideProfile.displayName,
        requested_rate_cents: application.requestedRateCents,
        status: application.status,
        availability_confirmed: application.availabilityConfirmed ? "yes" : "no",
        created_at: application.createdAt.toISOString(),
      }));
      break;
    }
    default:
      return NextResponse.json({ error: "unknown_export" }, { status: 400 });
  }

  await logAudit({
    actorId: user.id,
    action: `admin.export.${type}`,
    entityType: "Platform",
    metadata: { rows: rows.length },
  });

  const csv = toCsv(rows);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="guidehub-${type}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
