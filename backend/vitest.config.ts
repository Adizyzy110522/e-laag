import { fileURLToPath } from "node:url";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
import { hashPassword } from "./src/auth";

// Note: `npm test` goes through scripts/run-vitest.mjs, which fixes the drive-letter case
// of the working folder first. Otherwise Vitest can load itself twice on Windows and every
// test file crashes.
export default defineConfig(async () => {
  const migrations = await readD1Migrations(fileURLToPath(new URL("migrations", import.meta.url)));
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.jsonc" },
        miniflare: {
          // Test-only values. The real ones are Worker secrets.
          bindings: {
            TEST_MIGRATIONS: migrations,
            TOKEN_SECRET: "test-secret-0123456789",
            OWNER_PASSWORD_HASH: await hashPassword("correct horse"),
          },
        },
      }),
    ],
    test: { setupFiles: ["./test/apply-migrations.ts"] },
  };
});
