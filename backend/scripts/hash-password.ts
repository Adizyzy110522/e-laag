// Turns the owner's Dev password into a hash for the Worker secret OWNER_PASSWORD_HASH.
// The password is typed here without being shown, and neither it nor the hash is saved
// anywhere: copy the printed hash straight into `wrangler secret put`.
// Run with: npm run hash-password
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { hashPassword } from "../src/auth";

// Only run in a real terminal. In Git Bash (mintty) or with piped input, Node can't hide
// what's typed and the password would show on screen, so refuse instead.
if (!process.stdin.isTTY) {
  console.error("Please run this in PowerShell or Windows Terminal, where the password can be hidden:");
  console.error("  cd C:\\dev\\e-laag\\backend; npm run hash-password");
  process.exit(1);
}

// Readline echoes typing to its output; give it one that throws everything away, so the
// password never appears on screen. Prompts go straight to stdout instead.
const silent = new Writable({ write: (_chunk, _enc, done) => done() });
const rl = createInterface({ input: process.stdin, output: silent, terminal: true });
const lines = rl[Symbol.asyncIterator]();

async function ask(prompt: string): Promise<string> {
  process.stdout.write(prompt);
  const next = await lines.next();
  process.stdout.write("\n");
  return next.done ? "" : next.value;
}

const first = await ask("Dev password: ");
const again = await ask("Type it again: ");
rl.close();

if (!first) {
  console.error("No password typed. Nothing was made.");
  process.exit(1);
}
if (first !== again) {
  console.error("The two passwords don't match. Nothing was made.");
  process.exit(1);
}

// Sign-in is limited per network, so a long password is the main defence. Warn, don't block.
if (first.length < 12) console.warn("\nTip: a password of 12 or more characters is much harder to guess.");

const hash = await hashPassword(first);
console.log("\nRun this in backend/, and paste the line below when it asks for the value:\n");
console.log("  npx wrangler secret put OWNER_PASSWORD_HASH\n");
console.log(hash);
