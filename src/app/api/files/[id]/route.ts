import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { readStoredFile } from "@/lib/files";
import { verifyFileSignature } from "@/lib/signed-url";

/**
 * Access-controlled file delivery. Public images are cacheable; private
 * documents require either a short-lived signature (admin review) or an
 * authenticated owner/administrator session.
 */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const file = await prisma.fileObject.findUnique({ where: { id } });
  if (!file || file.deletedAt) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const url = new URL(request.url);
  const signed = verifyFileSignature(file.id, url.searchParams.get("exp"), url.searchParams.get("sig"));

  if (!signed && file.visibility === "PRIVATE") {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    const isOwner = file.ownerUserId === user.id;
    const isAdmin = user.role === "ADMIN";
    if (!isOwner && !isAdmin) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }
  }

  try {
    const buffer = await readStoredFile(file.storageKey);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": file.mimeType,
        "Content-Length": String(buffer.length),
        "Content-Disposition": `inline; filename="${encodeURIComponent(file.originalName)}"`,
        "Cache-Control": file.visibility === "PUBLIC" ? "public, max-age=86400" : "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
      },
    });
  } catch {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
}
