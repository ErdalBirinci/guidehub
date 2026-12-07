#!/usr/bin/env node
/**
 * Preflight for a production deployment (Vercel).
 *
 * Usage:
 *   npm run deploy:check
 *   npm run deploy:check -- --production
 *
 * Reads the process environment (and .env when present). Exits non-zero on a
 * missing or unsafe required value; warnings do not fail.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const production = process.argv.includes("--production");

function loadEnvFile() {
  for (const name of [".env", ".env.local"]) {
    const file = resolve(process.cwd(), name);
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
      const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
      if (!match || match[1].startsWith("#")) continue;
      if (process.env[match[1]] !== undefined) continue;
      process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
    }
  }
}

const failures = [];
const warnings = [];

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) failures.push(`${name} is required`);
  return value ?? "";
}

function optional(name) {
  return process.env[name]?.trim() ?? "";
}

loadEnvFile();

const databaseUrl = required("DATABASE_URL");
const appUrl = required("APP_URL");
const sessionSecret = required("SESSION_SECRET");
const fileUrlSecret = required("FILE_URL_SECRET");

if (appUrl) {
  let parsed;
  try {
    parsed = new URL(appUrl);
  } catch {
    failures.push("APP_URL must be a valid absolute URL");
  }
  if (parsed) {
    if (production && parsed.protocol !== "https:") failures.push("APP_URL must use https in production");
    if (appUrl.endsWith("/")) warnings.push("APP_URL should not end with a slash");
    if (production && /localhost|127\.0\.0\.1/.test(parsed.hostname)) {
      failures.push("APP_URL still points at localhost");
    }
  }
}

for (const [name, value] of [
  ["SESSION_SECRET", sessionSecret],
  ["FILE_URL_SECRET", fileUrlSecret],
]) {
  if (value && value.length < 32) failures.push(`${name} should be at least 32 characters`);
  if (value && /change-me|development-only|ci-only/i.test(value)) {
    failures.push(`${name} still contains the placeholder value`);
  }
}

if (databaseUrl) {
  if (!/^postgres(ql)?:\/\//.test(databaseUrl)) failures.push("DATABASE_URL must be a PostgreSQL URL");
  if (production && /localhost|127\.0\.0\.1/.test(databaseUrl)) {
    failures.push("DATABASE_URL still points at localhost");
  }
  if (production && !/sslmode=require/.test(databaseUrl)) {
    warnings.push("DATABASE_URL does not set sslmode=require");
  }
}

const storageDriver = optional("STORAGE_DRIVER") || "local";
if (storageDriver === "s3") {
  for (const name of ["S3_BUCKET", "S3_REGION", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"]) {
    required(name);
  }
  if (optional("S3_REGION") === "auto" && !optional("S3_ENDPOINT")) {
    warnings.push("S3_REGION=auto usually needs S3_ENDPOINT (R2/MinIO)");
  }
} else if (storageDriver === "vercel-blob") {
  if (!optional("BLOB_STORE_ID") && !optional("BLOB_READ_WRITE_TOKEN")) {
    failures.push("BLOB_STORE_ID or BLOB_READ_WRITE_TOKEN is required for STORAGE_DRIVER=vercel-blob");
  }
} else if (production || process.env.VERCEL) {
  failures.push(
    "STORAGE_DRIVER must be s3 or vercel-blob on Vercel: local disk is ephemeral and read-only, so uploads would fail",
  );
}

if (!optional("RESEND_API_KEY")) {
  warnings.push("RESEND_API_KEY is empty: verification and reset emails will not be delivered");
}
if (!optional("EMAIL_FROM")) warnings.push("EMAIL_FROM is empty: the default no-reply address will be used");

if (warnings.length > 0) {
  console.warn("Warnings:");
  for (const warning of warnings) console.warn(`  - ${warning}`);
}

if (failures.length > 0) {
  console.error("Deployment preflight failed:");
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

console.log(`Deployment preflight passed (${production ? "production" : "non-production"}).`);
