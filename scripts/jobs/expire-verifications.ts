/**
 * Verification document expiry.
 *
 * Finds approved guide documents whose expiry date has passed, marks them
 * EXPIRED, notifies the guide, and moves an APPROVED profile back to PENDING
 * when the expired document was the one supporting the approval.
 *
 * Runs outside Next (tsx), so notification rows are written directly with the
 * same shape/keys as `@/lib/notifications` (which imports `server-only` and
 * cannot be loaded by a plain Node process).
 *
 * Idempotent: runs again find no APPROVED documents past their expiry.
 *
 * Usage: npm run jobs:expire-verifications
 */
import { loadLocalEnv } from "./env";
function startOfTodayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

async function main(): Promise<void> {
  loadLocalEnv();

  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient();
  const now = new Date();
  const today = startOfTodayUtc();

  try {
    const documents = await prisma.guideDocument.findMany({
      where: { status: "APPROVED", expiresAt: { not: null, lt: today } },
      include: {
        guideProfile: {
          include: {
            user: { select: { id: true, locale: true } },
            verifications: { where: { status: "APPROVED" }, select: { id: true, documentId: true } },
          },
        },
      },
      orderBy: { expiresAt: "asc" },
      take: 500,
    });

    let expired = 0;
    let demoted = 0;

    for (const document of documents) {
      const profile = document.guideProfile;
      const backedApproval = profile.verifications.some((verification) => verification.documentId === document.id);
      const shouldDemote = backedApproval && profile.verificationStatus === "APPROVED";

      await prisma.$transaction(async (tx) => {
        await tx.guideDocument.update({
          where: { id: document.id },
          data: {
            status: "EXPIRED",
            reviewedAt: now,
            reviewNotes: `Expired automatically on ${now.toISOString().slice(0, 10)} (expiry was ${document.expiresAt?.toISOString().slice(0, 10)}).`,
          },
        });

        if (shouldDemote) {
          await tx.guideProfile.update({
            where: { id: profile.id },
            data: { verificationStatus: "PENDING", verifiedAt: null },
          });
          await tx.guideVerification.create({
            data: {
              guideProfileId: profile.id,
              status: "PENDING",
              notes: `Document ${document.id} expired on ${document.expiresAt?.toISOString().slice(0, 10)}; verification reopened for review.`,
            },
          });
        }

        await tx.notification.create({
          data: {
            userId: profile.user.id,
            type: "SYSTEM",
            titleKey: "notify.guideVerificationRejected.title",
            bodyKey: "guide.verification.expiredWarning",
            params: { documentType: document.type },
            link: `/${profile.user.locale}/dashboard/guide/verification`,
          },
        });
      });

      expired += 1;
      if (shouldDemote) demoted += 1;
    }

    console.log(
      `[expire-verifications] expired=${expired} demotedProfiles=${demoted} checkedAt=${now.toISOString()} windowStart=${today.toISOString()}`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("[expire-verifications] failed", error);
  process.exitCode = 1;
});
