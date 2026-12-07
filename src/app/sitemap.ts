import type { MetadataRoute } from "next";
import { env } from "@/lib/env";
import { locales } from "@/lib/i18n";
import { prisma } from "@/lib/db";

export const revalidate = 3600;

const staticPaths = [
  "",
  "guides",
  "pricing",
  "how-it-works",
  "for-agencies",
  "for-guides",
  "about",
  "contact",
  "faq",
  "legal/privacy",
  "legal/terms",
  "legal/cookies",
  "legal/gdpr",
];

function urlFor(locale: string, path: string): string {
  return `${env.appUrl}/${locale}${path ? `/${path}` : ""}`;
}

function languagesFor(path: string): Record<string, string> {
  const languages: Record<string, string> = {};
  for (const locale of locales) languages[locale] = urlFor(locale, path);
  return languages;
}

/** Public pages plus approved, visible guide profiles, with EN/TR alternates. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const lastModified = new Date();
  const entries: MetadataRoute.Sitemap = staticPaths.map((path) => ({
    url: urlFor("en", path),
    lastModified,
    changeFrequency: path === "" ? "weekly" : "monthly",
    priority: path === "" ? 1 : path === "guides" ? 0.9 : 0.6,
    alternates: { languages: languagesFor(path) },
  }));

  try {
    const guides = await prisma.guideProfile.findMany({
      where: {
        isPublic: true,
        visibleInSearch: true,
        verificationStatus: "APPROVED",
        user: { status: "ACTIVE", deletedAt: null },
      },
      select: { id: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
      take: 5000,
    });

    for (const guide of guides) {
      const path = `guides/${guide.id}`;
      entries.push({
        url: urlFor("en", path),
        lastModified: guide.updatedAt,
        changeFrequency: "weekly",
        priority: 0.8,
        alternates: { languages: languagesFor(path) },
      });
    }
  } catch (error) {
    // The sitemap must still answer if the database is briefly unavailable.
    console.error("sitemap: could not load guide profiles", error);
  }

  return entries;
}
