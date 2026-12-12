/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from "fs";
import { dirname, join, resolve, sep } from "path";

// E-laag: Dev is the owner's private admin app. None of its code may ever end up in E-Laag,
// and Metro bundles whatever E-Laag imports, so this test fails on any import that reaches
// into the dev/ folder.

const mobile = resolve(__dirname, "..", "..");
const devRoot = resolve(mobile, "..", "dev");

// Every relative or "dev/..." module path a file asks for (import, export ... from, require).
function specifiers(source: string): string[] {
  const out: string[] = [];
  const re = /(?:from\s+|require\(\s*|import\(\s*|import\s+)["']([^"']+)["']/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source))) out.push(m[1]);
  return out;
}

// The imports in `source` (a file at `file`) that point into dev/.
export function devImports(file: string, source: string): string[] {
  return specifiers(source).filter((s) => {
    if (s === "dev" || s.startsWith("dev/")) return true;
    if (!s.startsWith(".")) return false;
    const target = resolve(dirname(file), s);
    return target === devRoot || target.startsWith(devRoot + sep);
  });
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === "node_modules" ? [] : sourceFiles(p);
    return /\.(ts|tsx|js|jsx)$/.test(name) ? [p] : [];
  });
}

describe("E-Laag never imports E-laag: Dev", () => {
  it("the scanner spots an import into dev/", () => {
    const fake = join(mobile, "src", "data", "fake.ts");
    expect(devImports(fake, `import x from "../../../dev/app/index";`)).toHaveLength(1);
    expect(devImports(fake, `const y = require("dev/src/api");`)).toHaveLength(1);
    expect(devImports(fake, `import { places } from "./mock";`)).toHaveLength(0);
  });

  it("no file in app/ or src/ imports from dev/", () => {
    const offenders = ["app", "src"]
      .flatMap((d) => sourceFiles(join(mobile, d)))
      .filter((f) => f !== __filename) // this file holds sample imports on purpose
      .flatMap((f) => devImports(f, readFileSync(f, "utf8")).map((s) => `${f}: ${s}`));
    expect(offenders).toEqual([]);
  });
});
