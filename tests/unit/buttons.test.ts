import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buttonClasses } from "@/components/ui/primitives";

const srcDir = join(process.cwd(), "src");

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? tsxFiles(path) : path.endsWith(".tsx") ? [path] : [];
  });
}

describe("button variants", () => {
  it("keeps the on-dark variant legible on dark surfaces", () => {
    const classes = buttonClasses("onDark", "lg");

    expect(classes).toContain("text-white");
    expect(classes).toContain("bg-transparent");
    expect(classes).not.toContain("text-petrol-800");
  });

  it("never recolours the light outline variant at the call site", () => {
    // Light and dark colours on the same element are resolved by stylesheet
    // order, not class order, which previously produced white-on-white
    // registration buttons. Use the onDark variant instead.
    const offenders = tsxFiles(srcDir).flatMap((file) => {
      const source = readFileSync(file, "utf8");
      return [...source.matchAll(/<Button(?:Link)?\b[\s\S]*?>/g)]
        .map((match) => match[0])
        .filter((tag) => tag.includes('variant="outline"'))
        .filter((tag) =>
          /className="[^"]*\b(?:bg|text)-(?:white|transparent|petrol|orange|slate|emerald|red)/.test(tag),
        )
        .map(() => file);
    });

    expect(offenders).toEqual([]);
  });

  it("never recolours the light outline variant through buttonClasses", () => {
    const offenders = tsxFiles(srcDir).flatMap((file) => {
      const source = readFileSync(file, "utf8");
      return [...source.matchAll(/buttonClasses\(\s*"outline"[\s\S]*?\)/g)]
        .map((match) => match[0])
        .filter((call) =>
          /\b(?:bg|text)-(?:white|transparent|petrol|orange|slate|emerald|red)/.test(call),
        )
        .map(() => file);
    });

    expect(offenders).toEqual([]);
  });
});
