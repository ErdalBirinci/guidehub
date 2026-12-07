import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";

/**
 * GDPR-style data export for an agency. Company data, recruitment records and
 * commercial records are included. Private guide documents and guide personal
 * contact details are never included.
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const membership = await prisma.agencyMember.findFirst({
    where: { userId: user.id, agency: { deletedAt: null } },
    include: { agency: true },
  });
  if (!membership) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const agencyId = membership.agencyId;

  const [members, destinations, listings, applications, offers, assignments, commissions, invoices, reviews] =
    await Promise.all([
      prisma.agencyMember.findMany({
        where: { agencyId },
        include: { user: { select: { firstName: true, lastName: true, email: true } } },
      }),
      prisma.agencyDestination.findMany({
        where: { agencyId },
        include: { city: { select: { nameEn: true, countryCode: true } } },
      }),
      prisma.jobListing.findMany({
        where: { agencyId },
        include: {
          languages: { select: { languageCode: true } },
          expertise: { select: { category: { select: { slug: true } } } },
        },
      }),
      prisma.application.findMany({
        where: { listing: { agencyId } },
        include: {
          guideProfile: { select: { displayName: true } },
          listing: { select: { title: true } },
        },
      }),
      prisma.offer.findMany({
        where: { agencyId },
        include: { guideProfile: { select: { displayName: true } } },
      }),
      prisma.assignment.findMany({
        where: { agencyId },
        include: { guideProfile: { select: { displayName: true } } },
      }),
      prisma.commissionLedgerEntry.findMany({ where: { agencyId } }),
      prisma.invoice.findMany({ where: { userId: user.id } }),
      prisma.review.findMany({
        where: { agencyId },
        include: { author: { select: { firstName: true, lastName: true } } },
      }),
    ]);

  const exportData = {
    exportedAt: new Date().toISOString(),
    note:
      "GuideHub agency data export. Demonstration data may be included. Private guide documents are excluded by design.",
    agency: {
      name: membership.agency.name,
      slug: membership.agency.slug,
      countryCode: membership.agency.countryCode,
      registrationNumber: membership.agency.registrationNumber,
      website: membership.agency.website,
      email: membership.agency.email,
      phone: membership.agency.phone,
      description: membership.agency.description,
      agencyType: membership.agency.agencyType,
      customerMarkets: membership.agency.customerMarkets,
      verificationStatus: membership.agency.verificationStatus,
      createdAt: membership.agency.createdAt,
    },
    team: members.map((member) => ({
      name: `${member.user.firstName} ${member.user.lastName}`,
      email: member.user.email,
      role: member.role,
      memberSince: member.createdAt,
    })),
    destinations: destinations.map((destination) => ({
      city: destination.city.nameEn,
      countryCode: destination.city.countryCode,
    })),
    listings,
    applications: applications.map((application) => ({
      listing: application.listing.title,
      guide: application.guideProfile.displayName,
      requestedRateCents: application.requestedRateCents,
      status: application.status,
      coverMessage: application.coverMessage,
      createdAt: application.createdAt,
    })),
    offers: offers.map((offer) => ({
      guide: offer.guideProfile.displayName,
      startDate: offer.startDate,
      endDate: offer.endDate,
      dailyRateCents: offer.dailyRateCents,
      totalAmountCents: offer.totalAmountCents,
      status: offer.status,
      createdAt: offer.createdAt,
    })),
    assignments: assignments.map((assignment) => ({
      guide: assignment.guideProfile.displayName,
      startDate: assignment.startDate,
      endDate: assignment.endDate,
      dailyRateCents: assignment.dailyRateCents,
      totalAmountCents: assignment.totalAmountCents,
      status: assignment.status,
      createdAt: assignment.createdAt,
    })),
    commissionLedger: commissions,
    invoices,
    reviews: reviews.map((review) => ({
      author: `${review.author.firstName} ${review.author.lastName}`,
      overall: review.overall,
      comment: review.comment,
      createdAt: review.createdAt,
    })),
  };

  await logAudit({
    actorId: user.id,
    action: "agency.data_exported",
    entityType: "Agency",
    entityId: agencyId,
  });

  return new NextResponse(JSON.stringify(exportData, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="guidehub-agency-${membership.agency.slug}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
