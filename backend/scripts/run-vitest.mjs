// Starts Vitest from this folder's real, correctly-cased path.
// On Windows a shell may start us in "c:\dev\..." while Node resolves modules as "C:\dev\...".
// Vitest then loads two copies of itself and every test file fails with errors like
// "Cannot read properties of undefined (reading 'config')". Fixing the case of the working
// folder before Vitest starts avoids that.
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { join } from "node:path";

const cwd = realpathSync.native(process.cwd());
const vitest = join(cwd, "node_modules", "vitest", "vitest.mjs");
const run = spawnSync(process.execPath, [vitest, ...process.argv.slice(2)], { cwd, stdio: "inherit" });
process.exit(run.status ?? 1);
