#!/usr/bin/env node
import { readFileSync } from "node:fs";

function parseHarness(argv) {
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--harness") {
      const value = argv[i + 1];
      if (value === "codex" || value === "antigravity") return value;
      break;
    }
    if (argv[i].startsWith("--harness=")) {
      const value = argv[i].slice("--harness=".length);
      if (value === "codex" || value === "antigravity") return value;
      break;
    }
  }
  return undefined;
}

function failClosed(harness, message) {
  const reason = `Damage Control failed closed: ${message}`.slice(0, 3000);
  if (harness === "antigravity") {
    return JSON.stringify({ decision: "deny", reason });
  }
  return JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: reason,
    },
  });
}

const harness = parseHarness(process.argv.slice(2));
if (!harness) {
  process.stdout.write(failClosed("codex", "Expected --harness codex|antigravity"));
  process.exit(0);
}

try {
  const rawInput = readFileSync(0, "utf8");
  const { runExternalHook } = await import(
    "../pi/profiles/default/lib/damage-control/external-hooks.ts"
  );
  const output = await runExternalHook(harness, rawInput);
  if (output) process.stdout.write(output);
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stdout.write(failClosed(harness, message));
}
process.exit(0);
