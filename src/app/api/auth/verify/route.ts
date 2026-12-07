import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { consumeToken } from "@/lib/auth/tokens";
import { logAudit } from "@/lib/audit";
import { resolveLocale } from "@/lib/i18n";

/** Email verification link target. The token is single-use and time limited. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token");
  const locale = resolveLocale(url.searchParams.get("locale"));

  if (!token) {
    return NextResponse.redirect(new URL(`/${locale}/verify-email?error=invalid`, request.url));
  }

  const consumed = await consumeToken(token, "EMAIL_VERIFICATION");
  if (!consumed) {
    return NextResponse.redirect(new URL(`/${locale}/verify-email?error=invalid`, request.url));
  }

  await prisma.user.update({
    where: { id: consumed.userId },
    data: { emailVerifiedAt: new Date() },
  });
  await logAudit({
    actorId: consumed.userId,
    action: "auth.email_verified",
    entityType: "User",
    entityId: consumed.userId,
  });

  return NextResponse.redirect(new URL(`/${locale}/verify-email?verified=1`, request.url));
}
