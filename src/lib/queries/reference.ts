import { cache } from "react";
import { prisma } from "@/lib/db";

export const getCountries = cache(async () => {
  return prisma.country.findMany({ where: { isActive: true }, orderBy: { nameEn: "asc" } });
});

export const getCities = cache(async (countryCode?: string) => {
  return prisma.city.findMany({
    where: { isActive: true, ...(countryCode ? { countryCode } : {}) },
    include: { country: true },
    orderBy: [{ nameEn: "asc" }],
  });
});

export const getLanguages = cache(async () => {
  return prisma.language.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { nameEn: "asc" }] });
});

export const getExpertiseCategories = cache(async () => {
  return prisma.expertiseCategory.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { nameEn: "asc" }],
  });
});

export const getPlans = cache(async () => {
  return prisma.subscriptionPlan.findMany({
    where: { isActive: true },
    orderBy: [{ audience: "asc" }, { sortOrder: "asc" }],
  });
});

export function localizedName(
  row: { nameEn: string; nameTr: string },
  locale: string,
): string {
  return locale === "tr" ? row.nameTr : row.nameEn;
}
