#!/usr/bin/env node
/**
 * Local development PostgreSQL (no admin rights required).
 *
 *   npm run db:start   start the embedded PostgreSQL cluster (keeps running)
 *   npm run db:stop    stop it
 *
 * Data is stored in .data/pg and ignored by git. For production use a managed
 * PostgreSQL instance and set DATABASE_URL accordingly.
 */
import EmbeddedPostgres from "embedded-postgres";
import { existsSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { execSync } from "node:child_process";

const ROOT = resolve(process.cwd());
const DATA_DIR = resolve(ROOT, ".data/pg");
const PID_FILE = resolve(ROOT, ".data/pg.pid");
const PORT = Number(process.env.PG_PORT || 5433);
const DB_NAME = "guidehub";
const USER = "guidehub";
const PASSWORD = "guidehub";

const command = process.argv[2] || "start";

function isListening() {
  try {
    const out = execSync(`netstat -ano | grep ":${PORT}" | grep LISTENING`, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return out.trim().length > 0;
  } catch {
    return false;
  }
}

async function start() {
  if (isListening()) {
    console.log(`PostgreSQL already listening on 127.0.0.1:${PORT}.`);
    return;
  }
  mkdirSync(resolve(ROOT, ".data"), { recursive: true });
  const isNew = !existsSync(resolve(DATA_DIR, "PG_VERSION"));

  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: USER,
    password: PASSWORD,
    port: PORT,
    persistent: true,
    onLog: () => {},
    // UTF-8 is required for Turkish, Cyrillic and other non-Latin content.
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
  });

  if (isNew) {
    console.log("Initialising local PostgreSQL cluster…");
    await pg.initialise();
  }
  await pg.start();
  if (isNew) {
    await pg.createDatabase(DB_NAME);
    console.log(`Created database "${DB_NAME}".`);
  }
  writeFileSync(PID_FILE, String(process.pid));
  console.log(`PostgreSQL ready: postgresql://${USER}:${PASSWORD}@127.0.0.1:${PORT}/${DB_NAME}`);

  const shutdown = async () => {
    try {
      await pg.stop();
    } finally {
      rmSync(PID_FILE, { force: true });
      process.exit(0);
    }
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  // Keep the supervisor process alive; PostgreSQL runs as a child process.
  setInterval(() => {}, 1 << 30);
}

async function stop() {
  if (!existsSync(PID_FILE)) {
    console.log("No local database supervisor found. It may not be running.");
    return;
  }
  const pid = Number(readFileSync(PID_FILE, "utf8").trim());
  try {
    process.kill(pid, "SIGTERM");
  } catch {
    /* already gone */
  }
  rmSync(PID_FILE, { force: true });
  console.log("Requested local PostgreSQL shutdown.");
}

if (command === "start") {
  start().catch((error) => {
    console.error("Failed to start local PostgreSQL:", error);
    process.exit(1);
  });
} else if (command === "stop") {
  stop();
} else {
  console.log("Usage: node scripts/db.mjs [start|stop]");
}
