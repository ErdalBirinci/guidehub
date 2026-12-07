#!/usr/bin/env node
/**
 * Reports translation keys used in src/ that are missing from the dictionaries.
 * Usage: node scripts/check-i18n.mjs
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const dictDirs = { en: join(root, "src/lib/i18n/messages/en"), tr: join(root, "src/lib/i18n/messages/tr") };

const keys = { en: new Set(), tr: new Set() };
for (const [locale, dir] of Object.entries(dictDirs)) {
  for (const file of readdirSync(dir)) {
    if (!file.endsWith(".ts") || file === "index.ts") continue;
    const text = readFileSync(join(dir, file), "utf8");
    for (const match of text.matchAll(/^\s{2}"([^"]+)":/gm)) keys[locale].add(match[1]);
  }
}

const files = [];
const walk = (dir) => {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full);
    else if (/\.(ts|tsx)$/.test(entry)) files.push(full);
  }
};
walk(join(root, "src"));

const used = new Set();
const templatePrefixes = new Set();
for (const file of files) {
  const text = readFileSync(file, "utf8");
  for (const match of text.matchAll(/\bt\("([a-zA-Z0-9_.-]+)"/g)) used.add(match[1]);
  for (const match of text.matchAll(/\bt\(`([^`$]+)\$\{/g)) templatePrefixes.add(match[1]);
}

const missingIn = (locale) => {
  const out = [...used].filter((key) => !key.endsWith(".") && !keys[locale].has(key)).sort();
  for (const prefix of templatePrefixes) {
    if (prefix.endsWith(".")) continue; // dynamic object root, e.g. t(`agency.team.roles.${role}`)
    const hasPrefix = [...keys[locale]].some((key) => key.startsWith(prefix));
    if (!hasPrefix) out.push(`${prefix}*`);
  }
  return out;
};

const enMissing = missingIn("en");
const trMissing = missingIn("tr");
console.log(`used: ${used.size}`);
console.log(`missing in en (${enMissing.length}):`);
for (const key of enMissing) console.log(`  ${key}`);
console.log(`missing in tr (${trMissing.length}):`);
for (const key of trMissing) console.log(`  ${key}`);
process.exitCode = enMissing.length + trMissing.length > 0 ? 1 : 0;
