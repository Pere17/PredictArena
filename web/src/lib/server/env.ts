import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Server secrets. The project keeps one .env at the repository root, shared with
 * the Python app; values set in the real environment win. Never import this from
 * client code (the "server-only" import makes that a build error).
 */
let rootEnv: Record<string, string> | null = null;

function loadRootEnv(): Record<string, string> {
  if (rootEnv) return rootEnv;
  rootEnv = {};
  for (const file of [path.resolve(/* turbopackIgnore: true */ process.cwd(), "..", ".env"), path.resolve(/* turbopackIgnore: true */ process.cwd(), ".env.local")]) {
    try {
      for (const line of readFileSync(file, "utf-8").split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
        if (!m) continue;
        let v = m[2];
        if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
        else v = v.replace(/\s+#.*$/, "");
        rootEnv[m[1]] ??= v;
      }
    } catch { /* file is optional */ }
  }
  return rootEnv;
}

export function env(name: string): string {
  return (process.env[name] ?? loadRootEnv()[name] ?? "").trim();
}
