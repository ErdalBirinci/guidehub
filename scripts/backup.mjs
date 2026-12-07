#!/usr/bin/env node
/**
 * PostgreSQL backup using pg_dump's custom format.
 *
 * Usage: npm run db:backup
 * Env:   DATABASE_URL (or .env), PG_DUMP (optional explicit binary),
 *        BACKUP_DIR (default ./backups), BACKUP_KEEP (default 14).
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync } from "node:fs";
import { join, resolve } from "node:path";

function loadEnvFile() {
  const file = resolve(process.cwd(), ".env");
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!match) continue;
    const key = match[1];
    if (process.env[key]) continue;
    process.env[key] = match[2].replace(/^["']|["']$/g, "");
  }
}

function findPgDump() {
  if (process.env.PG_DUMP) return process.env.PG_DUMP;
  const embedded = resolve(process.cwd(), "node_modules", "@embedded-postgres");
  if (existsSync(embedded)) {
    for (const pkg of readdirSync(embedded)) {
      for (const rel of ["native/bin/pg_dump.exe", "native/bin/pg_dump", "bin/pg_dump.exe", "bin/pg_dump"]) {
        const candidate = join(embedded, pkg, rel);
        if (existsSync(candidate)) return candidate;
      }
    }
  }
  return "pg_dump";
}

loadEnvFile();

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is required (set it in .env or the environment).");
  process.exit(1);
}

const backupDir = resolve(process.cwd(), process.env.BACKUP_DIR || "backups");
const keep = Number(process.env.BACKUP_KEEP || 14);
mkdirSync(backupDir, { recursive: true });

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const target = join(backupDir, `guidehub-${stamp}.dump`);

const result = spawnSync(
  findPgDump(),
  ["--dbname", databaseUrl, "--format=custom", "--no-owner", "--no-privileges", "--file", target],
  { stdio: "inherit" },
);

if (result.error) {
  console.error(`Could not run pg_dump (${result.error.message}). Set PG_DUMP to its full path.`);
  process.exit(1);
}
if (result.status !== 0) {
  console.error(`pg_dump exited with status ${result.status}; no backup was kept.`);
  process.exit(result.status ?? 1);
}

const dumps = readdirSync(backupDir)
  .filter((name) => name.startsWith("guidehub-") && name.endsWith(".dump"))
  .sort();
for (const stale of dumps.slice(0, Math.max(0, dumps.length - keep))) {
  unlinkSync(join(backupDir, stale));
}

console.log(`Backup written to ${target} (${dumps.length} kept, retention ${keep}).`);
console.log(`Restore with: pg_restore --clean --if-exists --dbname "$DATABASE_URL" "${target}"`);
