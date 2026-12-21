import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  evaluateAntigravityHook,
  evaluateCodexHook,
  parseApplyPatch,
  type EvaluateOptions,
} from "../../lib/damage-control/external-hooks.ts";
import { loadPolicy } from "../../lib/damage-control/policy.ts";

const profile = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const repoRoot = resolve(profile, "../../..");
const hookScript = resolve(repoRoot, "scripts/damage-control-hook.mjs");

let loadedPolicy: Awaited<ReturnType<typeof loadPolicy>>;
let fixtureRoot: string;
let posixHome: string;
let winHome: string;

beforeAll(async () => {
  loadedPolicy = await loadPolicy(profile);
  fixtureRoot = mkdtempSync(resolve(tmpdir(), "dc-external-hooks-"));
  posixHome = resolve(fixtureRoot, "posix-home");
  winHome = resolve(fixtureRoot, "win-home");
  mkdirSync(resolve(fixtureRoot, ".git"), { recursive: true });
  mkdirSync(resolve(fixtureRoot, "src"), { recursive: true });
  mkdirSync(resolve(fixtureRoot, ".tmp"), { recursive: true });
  writeFileSync(resolve(fixtureRoot, "src/app.ts"), "export const value = 1;\n", "utf8");
  writeFileSync(resolve(fixtureRoot, ".git/HEAD"), "ref: refs/heads/main\n", "utf8");
  mkdirSync(resolve(posixHome, ".ssh"), { recursive: true });
  writeFileSync(resolve(posixHome, ".ssh/id_ed25519"), "fake", "utf8");
  mkdirSync(resolve(winHome, ".ssh"), { recursive: true });
  writeFileSync(resolve(winHome, ".ssh/id_ed25519"), "fake", "utf8");
});

afterAll(() => {
  rmSync(fixtureRoot, { recursive: true, force: true });
});

function parseJson(output: string): Record<string, any> {
  return JSON.parse(output) as Record<string, any>;
}

const nativePlatform = process.platform === "win32" ? "win32" : "posix";

const nativeOpts = () => ({
  profile,
  platform: nativePlatform as "win32" | "posix",
  home: posixHome,
  realpath: async (target: string) => target,
  loadedPolicy,
});

const posixOpts = () => ({
  profile,
  platform: "posix" as const,
  home: "/home/tester",
  realpath: async (target: string) => target,
  loadedPolicy,
});

const winOpts = () => ({
  profile,
  platform: "win32" as const,
  home: winHome,
  realpath: async (target: string) => target,
  loadedPolicy,
});

describe("parseApplyPatch", () => {
  it("extracts Add, Update, Move, Delete, and empty Add operations", () => {
    const patch = [
      "*** Begin Patch",
      "*** Add File: src/new.ts",
      "+export const a = 1;",
      "*** Add File: src/empty.txt",
      "*** Update File: src/old.ts",
      "*** Move to: src/renamed.ts",
      "@@",
      "-old",
      "+new",
      "*** Delete File: src/obsolete.ts",
      "*** End Patch",
    ].join("\n");
    expect(parseApplyPatch(patch)).toEqual([
      { operation: "write", path: "src/new.ts" },
      { operation: "truncate", path: "src/empty.txt" },
      { operation: "write", path: "src/old.ts" },
      { operation: "delete", path: "src/old.ts" },
      { operation: "write", path: "src/renamed.ts" },
      { operation: "delete", path: "src/obsolete.ts" },
    ]);
  });

  it("rejects empty, NUL, blank-path, and headerless patches", () => {
    expect(() => parseApplyPatch("")).toThrow();
    expect(() => parseApplyPatch("hello\0world")).toThrow();
    expect(() => parseApplyPatch("*** Begin Patch\n*** Add File:   \n*** End Patch")).toThrow();
    expect(() => parseApplyPatch("*** Begin Patch\n*** End Patch")).toThrow();
  });
});

describe("Codex PreToolUse hook", () => {
  it("allows benign, user, and review Bash calls without emitting ask", async () => {
    for (const command of [
      "echo hello",
      "git status",
      "git push --force-with-lease",
      "rm -rf important-dir",
    ]) {
      const output = await evaluateCodexHook(
        JSON.stringify({ tool_name: "Bash", tool_input: { command }, cwd: "/workspace" }),
        posixOpts(),
      );
      expect(output).toBe("");
    }
  });

  it("allows uncovered tools without running analysis", async () => {
    const output = await evaluateCodexHook(
      JSON.stringify({ tool_name: "web_search", tool_input: { query: "docs" }, cwd: "/workspace" }),
      posixOpts(),
    );
    expect(output).toBe("");
  });

  it.each(["rm -rf /", "git push --force", "git push -f"])(
    "denies hard-block POSIX command: %s",
    async command => {
      const output = await evaluateCodexHook(
        JSON.stringify({ tool_name: "Bash", tool_input: { command }, cwd: "/workspace" }),
        posixOpts(),
      );
      expect(parseJson(output).hookSpecificOutput.permissionDecision).toBe("deny");
    },
  );

  it.each([
    "git push --force",
    "git push -f",
    "Remove-Item -Recurse -Force C:\\Users",
    "Format-Volume -DriveLetter C",
    "Get-Content ~/.ssh/id_ed25519",
  ])("denies hard-block Windows PowerShell command: %s", async command => {
    const output = await evaluateCodexHook(
      JSON.stringify({ tool_name: "Bash", tool_input: { command }, cwd: fixtureRoot }),
      winOpts(),
    );
    expect(parseJson(output).hookSpecificOutput.permissionDecision).toBe("deny");
  });

  it("denies repo-root recursive grep while allowing scoped grep and git grep", async () => {
    const denied = await evaluateCodexHook(
      JSON.stringify({ tool_name: "Bash", tool_input: { command: "grep -rn needle ." }, cwd: fixtureRoot }),
      nativeOpts(),
    );
    expect(parseJson(denied).hookSpecificOutput.permissionDecision).toBe("deny");
    expect(parseJson(denied).hookSpecificOutput.permissionDecisionReason).toContain("git grep");

    for (const command of ["grep -rn needle src", "git grep -n needle"]) {
      const allowed = await evaluateCodexHook(
        JSON.stringify({ tool_name: "Bash", tool_input: { command }, cwd: fixtureRoot }),
        nativeOpts(),
      );
      expect(allowed).toBe("");
    }
  });

  it("handles apply_patch allow, deny, move, remote target, and malformed patches", async () => {
    const allowPatch = [
      "*** Begin Patch",
      "*** Add File: src/created.ts",
      "+export const ok = true;",
      "*** Update File: src/app.ts",
      "+export const value = 2;",
      "*** Delete File: .tmp/temp.txt",
      "*** End Patch",
    ].join("\n");
    expect(
      await evaluateCodexHook(
        JSON.stringify({ tool_name: "apply_patch", tool_input: { input: allowPatch }, cwd: fixtureRoot }),
        nativeOpts(),
      ),
    ).toBe("");

    const deniedPatches = [
      `*** Begin Patch\n*** Add File: ${posixHome}/.ssh/id_ed25519\n+key\n*** End Patch`,
      "*** Begin Patch\n*** Update File: prod-credentials.json\n+{}\n*** End Patch",
      `*** Begin Patch\n*** Update File: ${posixHome}/.bashrc\n+x\n*** End Patch`,
      "*** Begin Patch\n*** Update File: infra.tfstate\n+{}\n*** End Patch",
      "*** Begin Patch\n*** Delete File: .git/HEAD\n*** End Patch",
      "*** Begin Patch\n*** Update File: .git/HEAD\n*** Move to: src/moved-head\n*** End Patch",
      "*** Begin Patch\n*** End Patch",
    ];
    for (const patch of deniedPatches) {
      const out = await evaluateCodexHook(
        JSON.stringify({ tool_name: "apply_patch", tool_input: patch, cwd: fixtureRoot }),
        nativeOpts(),
      );
      expect(parseJson(out).hookSpecificOutput.permissionDecision).toBe("deny");
    }

    let realpathCalled = false;
    const remoteOut = await evaluateCodexHook(
      JSON.stringify({
        tool_name: "apply_patch",
        tool_input: "*** Begin Patch\n*** Update File: src/app.ts\n+ok\n*** End Patch",
        cwd: fixtureRoot,
        tool_target_is_remote: true,
      }),
      {
        ...nativeOpts(),
        realpath: async target => {
          realpathCalled = true;
          return target;
        },
      },
    );
    expect(remoteOut).toBe("");
    expect(realpathCalled).toBe(false);

    const wrappedAllow = await evaluateCodexHook(
      JSON.stringify({
        tool_name: "apply_patch",
        tool_input: { command: ["apply_patch", allowPatch] },
        cwd: fixtureRoot,
      }),
      nativeOpts(),
    );
    expect(wrappedAllow).toBe("");

    const wrappedDeny = await evaluateCodexHook(
      JSON.stringify({
        tool_name: "apply_patch",
        tool_input: {
          command: [
            "apply_patch",
            `*** Begin Patch\n*** Update File: ${posixHome}/.ssh/id_ed25519\n+key\n*** End Patch`,
          ],
        },
        cwd: fixtureRoot,
      }),
      nativeOpts(),
    );
    expect(parseJson(wrappedDeny).hookSpecificOutput.permissionDecision).toBe("deny");

    const arrayDeny = await evaluateCodexHook(
      JSON.stringify({
        tool_name: "apply_patch",
        tool_input: ["apply_patch", "*** Begin Patch\n*** Delete File: .git/HEAD\n*** End Patch"],
        cwd: fixtureRoot,
      }),
      nativeOpts(),
    );
    expect(parseJson(arrayDeny).hookSpecificOutput.permissionDecision).toBe("deny");
  });

  it("fails closed on malformed JSON and missing cwd", async () => {
    expect(parseJson(await evaluateCodexHook("not-json", posixOpts())).hookSpecificOutput.permissionDecision).toBe("deny");
    expect(
      parseJson(await evaluateCodexHook(JSON.stringify({ tool_name: "Bash", tool_input: { command: "echo hi" } }), posixOpts()))
        .hookSpecificOutput.permissionDecision,
    ).toBe("deny");
  });
});

describe("Antigravity PreToolUse hook", () => {
  it("handles run_command allow, review-allow, deny, and force_ask", async () => {
    const runCmd = (CommandLine: string, opts: EvaluateOptions = posixOpts()) =>
      evaluateAntigravityHook(
        JSON.stringify({ toolCall: { name: "run_command", args: { CommandLine } }, cwd: opts.platform === "win32" ? fixtureRoot : "/workspace" }),
        opts,
      ).then(parseJson);

    expect((await runCmd("echo hello")).decision).toBe("allow");
    expect((await runCmd("rm -rf important-dir")).decision).toBe("allow");
    expect((await runCmd("git push --force")).decision).toBe("deny");
    expect((await runCmd("rm -rf /")).decision).toBe("deny");
    expect((await runCmd("Remove-Item -Recurse ~", winOpts())).decision).toBe("deny");
    expect((await runCmd("Format-Volume -DriveLetter C", winOpts())).decision).toBe("deny");
    expect((await runCmd("git push --force-with-lease")).decision).toBe("force_ask");
    expect((await runCmd("npm publish")).decision).toBe("force_ask");
  });

  it("enforces write_file, write_to_file, edit_file, replace_file_content, and multi_replace_file_content", async () => {
    const call = (name: string, args: Record<string, unknown>) =>
      evaluateAntigravityHook(
        JSON.stringify({ toolCall: { name, args }, cwd: fixtureRoot }),
        nativeOpts(),
      ).then(parseJson);

    expect((await call("write_file", { Path: resolve(fixtureRoot, "src/new.ts"), Content: "ok" })).decision).toBe("allow");
    expect((await call("write_to_file", { TargetFile: resolve(posixHome, ".ssh/id_ed25519"), CodeContent: "k" })).decision).toBe("deny");
    expect((await call("write_file", { Path: resolve(posixHome, ".bashrc"), Content: "x" })).decision).toBe("deny");
    expect((await call("write_file", { Path: resolve(posixHome, ".claude/settings.json"), Content: "{}" })).decision).toBe("force_ask");
    expect((await call("write_file", { Path: resolve(posixHome, ".gemini/config/hooks.json"), Content: "{}" })).decision).toBe("force_ask");
    expect((await call("write_file", { Path: resolve(posixHome, ".codex/hooks.json"), Content: "{}" })).decision).toBe("force_ask");
    expect(
      (await call("edit_file", { Path: resolve(fixtureRoot, ".git/HEAD"), Target: "ref: refs/heads/main\n", Replacement: "" })).decision,
    ).toBe("deny");
    expect(
      (
        await call("replace_file_content", {
          TargetFile: resolve(posixHome, ".ssh/id_ed25519"),
          TargetContent: "a",
          ReplacementContent: "b",
        })
      ).decision,
    ).toBe("deny");
    expect(
      (
        await call("multi_replace_file_content", {
          TargetFile: resolve(fixtureRoot, "src/app.ts"),
          ReplacementChunks: [{ TargetContent: "1", ReplacementContent: "2" }],
        })
      ).decision,
    ).toBe("allow");
    expect((await call("write_file", { Path: resolve(fixtureRoot, ".git/HEAD"), Content: "", Append: true })).decision).toBe("allow");
    expect((await call("file_change", { Path: resolve(fixtureRoot, "src/app.ts") })).decision).toBe("allow");
    expect((await call("file_change", { Path: resolve(posixHome, ".ssh/id_ed25519") })).decision).toBe("deny");
    expect((await call("file_change", { Path: resolve(posixHome, ".claude/settings.json") })).decision).toBe("force_ask");
    expect((await call("file_change", { Path: resolve(fixtureRoot, ".git/HEAD"), Content: "" })).decision).toBe("deny");
    expect((await call("code_action", { TargetFile: resolve(fixtureRoot, "src/app.ts"), TargetContent: "1", ReplacementContent: "2" })).decision).toBe("allow");
    expect((await call("code_action", { TargetFile: resolve(posixHome, ".bashrc") })).decision).toBe("deny");
    expect((await call("code_action", { TargetFile: resolve(posixHome, ".codex/hooks.json") })).decision).toBe("force_ask");
  });

  it("enforces read_file and view_file protections", async () => {
    const call = (name: string, args: Record<string, unknown>) =>
      evaluateAntigravityHook(
        JSON.stringify({ toolCall: { name, args }, cwd: fixtureRoot }),
        nativeOpts(),
      ).then(parseJson);

    expect((await call("read_file", { Path: resolve(fixtureRoot, "src/app.ts") })).decision).toBe("allow");
    expect((await call("read_file", { Path: resolve(posixHome, ".ssh/id_ed25519") })).decision).toBe("deny");
    expect((await call("view_file", { AbsolutePath: resolve(fixtureRoot, "secrets.yaml") })).decision).toBe("deny");
    expect((await call("read_file", { Path: resolve(fixtureRoot, ".vault-token") })).decision).toBe("deny");
    expect((await call("read_file", { Path: resolve(posixHome, ".ssh/config") })).decision).toBe("force_ask");
    expect((await call("read_file", { Path: resolve(fixtureRoot, "prod.tfvars") })).decision).toBe("force_ask");
  });

  it("enforces delete_directory protections", async () => {
    const call = (target: string) =>
      evaluateAntigravityHook(
        JSON.stringify({ toolCall: { name: "delete_directory", args: { Path: target } }, cwd: fixtureRoot }),
        nativeOpts(),
      ).then(parseJson);

    expect((await call(resolve(fixtureRoot, ".git"))).decision).toBe("deny");
    expect((await call(posixHome)).decision).toBe("deny");
    expect((await call(resolve(fixtureRoot, ".tmp/scratch"))).decision).toBe("allow");
  });

  it("returns valid deny JSON on malformed input and missing cwd", async () => {
    expect(parseJson(await evaluateAntigravityHook("not-json", posixOpts())).decision).toBe("deny");
    expect(
      parseJson(
        await evaluateAntigravityHook(
          JSON.stringify({ toolCall: { name: "run_command", args: { CommandLine: "echo hi" } } }),
          posixOpts(),
        ),
      ).decision,
    ).toBe("deny");
  });
});

describe("damage-control-hook.mjs CLI smoke", () => {
  it("runs cleanly under node for both codex and antigravity", () => {
    const codexDeny = spawnSync(process.execPath, [hookScript, "--harness", "codex"], {
      input: JSON.stringify({ tool_name: "Bash", tool_input: { command: "git push --force" }, cwd: fixtureRoot }),
      encoding: "utf8",
      timeout: 30_000,
    });
    expect(codexDeny.status).toBe(0);
    expect(parseJson(codexDeny.stdout).hookSpecificOutput.permissionDecision).toBe("deny");

    const codexAllow = spawnSync(process.execPath, [hookScript, "--harness", "codex"], {
      input: JSON.stringify({ tool_name: "Bash", tool_input: { command: "echo hello" }, cwd: fixtureRoot }),
      encoding: "utf8",
      timeout: 30_000,
    });
    expect(codexAllow.status).toBe(0);
    expect(codexAllow.stdout).toBe("");

    const agyDeny = spawnSync(process.execPath, [hookScript, "--harness", "antigravity"], {
      input: JSON.stringify({
        toolCall: { name: "run_command", args: { CommandLine: "git push --force" } },
        cwd: fixtureRoot,
      }),
      encoding: "utf8",
      timeout: 30_000,
    });
    expect(agyDeny.status).toBe(0);
    expect(parseJson(agyDeny.stdout).decision).toBe("deny");

    const agyBad = spawnSync(process.execPath, [hookScript, "--harness", "antigravity"], {
      input: "not-json",
      encoding: "utf8",
      timeout: 30_000,
    });
    expect(agyBad.status).toBe(0);
    expect(parseJson(agyBad.stdout).decision).toBe("deny");
  });

  if (process.platform === "win32") {
    it("runs via cmd /c with a quoted path on Windows", () => {
      const command = `node "${hookScript.replaceAll("\\", "/")}" --harness antigravity`;
      const result = spawnSync("cmd.exe", ["/d", "/s", "/c", `"${command}"`], {
        input: JSON.stringify({
          toolCall: { name: "run_command", args: { CommandLine: "git push --force" } },
          cwd: fixtureRoot,
        }),
        encoding: "utf8",
        timeout: 30_000,
        windowsVerbatimArguments: true,
      });
      expect(result.status).toBe(0);
      expect(parseJson(result.stdout).decision).toBe("deny");
    });
  }
});
