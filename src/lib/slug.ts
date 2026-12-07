import { randomBytes } from "node:crypto";

const MAP: Record<string, string> = {
  ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u",
  Ç: "c", Ğ: "g", İ: "i", Ö: "o", Ş: "s", Ü: "u",
  ä: "a", å: "a", æ: "ae", ø: "o", ß: "ss", é: "e", è: "e", ê: "e",
  á: "a", í: "i", ó: "o", ú: "u", ñ: "n", ł: "l", ą: "a", ę: "e",
  ž: "z", š: "s", č: "c", ř: "r", ý: "y", ô: "o", â: "a", î: "i",
  û: "u", ë: "e", ï: "i",
};

export function slugify(value: string): string {
  const mapped = value
    .split("")
    .map((char) => MAP[char] ?? char)
    .join("");
  const base = mapped
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return base || "guidehub";
}

export function uniqueSuffix(): string {
  return randomBytes(3).toString("hex");
}

export function listingSlug(title: string): string {
  return `${slugify(title)}-${uniqueSuffix()}`;
}
