import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/** Load .env for scripts that run outside Next (Prisma CLI does this itself). */
export function loadLocalEnv(): void {
  if (process.env.DATABASE_URL) return;
  try {
    const raw = readFileSync(resolve(process.cwd(), ".env"), "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
      if (!match || match[1].startsWith("#")) continue;
      const value = match[2].replace(/^["']|["']$/g, "");
      if (process.env[match[1]] === undefined) process.env[match[1]] = value;
    }
  } catch {
    // No .env: rely on the process environment (production/CI).
  }
}
