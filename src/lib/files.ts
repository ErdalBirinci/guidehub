import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { FileVisibility } from "@prisma/client";
import { prisma } from "@/lib/db";

const STORAGE_ROOT = resolve(process.cwd(), "storage");

export type UploadPurpose = "guide_photo" | "guide_document" | "guide_cv" | "agency_logo" | "message_attachment" | "application_attachment";

const RULES: Record<UploadPurpose, { mimes: string[]; maxBytes: number; visibility: FileVisibility }> = {
  guide_photo: { mimes: ["image/jpeg", "image/png", "image/webp"], maxBytes: 5 * 1024 * 1024, visibility: "PUBLIC" },
  guide_document: { mimes: ["application/pdf", "image/jpeg", "image/png"], maxBytes: 8 * 1024 * 1024, visibility: "PRIVATE" },
  guide_cv: { mimes: ["application/pdf"], maxBytes: 5 * 1024 * 1024, visibility: "PRIVATE" },
  agency_logo: { mimes: ["image/jpeg", "image/png", "image/webp"], maxBytes: 4 * 1024 * 1024, visibility: "PUBLIC" },
  message_attachment: { mimes: ["application/pdf", "image/jpeg", "image/png"], maxBytes: 5 * 1024 * 1024, visibility: "PRIVATE" },
  application_attachment: { mimes: ["application/pdf"], maxBytes: 5 * 1024 * 1024, visibility: "PRIVATE" },
};

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
};

export class UploadError extends Error {
  code: "fileType" | "fileTooLarge" | "empty";
  constructor(code: UploadError["code"]) {
    super(code);
    this.code = code;
  }
}

async function sniff(buffer: Buffer): Promise<string | null> {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "image/png";
  }
  if (buffer.subarray(0, 4).toString("ascii") === "%PDF") return "application/pdf";
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export type StoredFile = {
  id: string;
  storageKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
};

/**
 * Validate and persist an uploaded file. Files are stored outside the public
 * directory; access always goes through the authorised file route.
 */
export async function storeUpload(
  file: File | null,
  purpose: UploadPurpose,
  ownerUserId: string,
): Promise<StoredFile> {
  if (!file || file.size === 0) throw new UploadError("empty");
  const rule = RULES[purpose];
  if (file.size > rule.maxBytes) throw new UploadError("fileTooLarge");
  const buffer = Buffer.from(await file.arrayBuffer());
  const sniffed = await sniff(buffer);
  if (!sniffed || !rule.mimes.includes(sniffed)) throw new UploadError("fileType");

  const extension = EXTENSIONS[sniffed] ?? "";
  const storageKey = `${rule.visibility === "PUBLIC" ? "public" : "private"}/${randomUUID()}${extension}`;
  const absolute = resolve(STORAGE_ROOT, storageKey);
  if (!absolute.startsWith(STORAGE_ROOT)) throw new UploadError("fileType");
  await mkdir(resolve(absolute, ".."), { recursive: true });
  await writeFile(absolute, buffer);

  const created = await prisma.fileObject.create({
    data: {
      storageKey,
      originalName: file.name.slice(0, 180) || "upload",
      mimeType: sniffed,
      sizeBytes: buffer.length,
      checksum: createHash("sha256").update(buffer).digest("hex"),
      visibility: rule.visibility,
      purpose,
      ownerUserId,
    },
  });

  return {
    id: created.id,
    storageKey: created.storageKey,
    originalName: created.originalName,
    mimeType: created.mimeType,
    sizeBytes: created.sizeBytes,
  };
}

export async function readStoredFile(storageKey: string): Promise<Buffer> {
  const absolute = resolve(STORAGE_ROOT, storageKey);
  if (!absolute.startsWith(STORAGE_ROOT)) throw new Error("Invalid storage key");
  return readFile(absolute);
}

export function isPdf(mime: string) {
  return mime === "application/pdf";
}
