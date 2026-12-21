#!/usr/bin/env node
import { readFileSync } from "node:fs";

const [flag, harness] = process.argv.slice(2);
if (flag !== "--harness" || (harness !== "codex" && harness !== "antigravity")) {
  process.stderr.write("Usage: damage-control-hook.mjs --harness codex|antigravity\n");
  process.exit(2);
}
// Import failure (missing Pi dependencies) exits non-zero; Codex onFailure "block" denies the call.
const { runExternalHook } = await import("../pi/profiles/default/lib/damage-control/external-hooks.ts");
process.stdout.write(await runExternalHook(harness, readFileSync(0, "utf8")));
