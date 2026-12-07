import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

/**
 * Integration tests run against the real database from .env. They are kept out
 * of `npm test` so the unit suite stays independent of Postgres.
 */
export default defineConfig(({ mode }) => {
  const root = fileURLToPath(new URL(".", import.meta.url));
  const env = loadEnv(mode, root, "");

  return {
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    test: {
      environment: "node",
      include: ["tests/integration/**/*.test.ts"],
      env: { DATABASE_URL: env.DATABASE_URL ?? process.env.DATABASE_URL ?? "" },
      testTimeout: 30_000,
      hookTimeout: 30_000,
      fileParallelism: false,
    },
  };
});
