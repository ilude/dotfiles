import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askHermesOverSsh, HERMES_TIMEOUT_MS, loadHermesSshTarget } from "../lib/hermes-ssh.ts";

const { execFile, stdin } = vi.hoisted(() => ({ execFile: vi.fn(), stdin: { on: vi.fn(), end: vi.fn() } }));
vi.mock("node:child_process", () => ({ execFile }));

describe("Hermes SSH handoff", () => {
  let dir: string;
  beforeEach(async () => {
    vi.resetAllMocks();
    dir = await mkdtemp(join(tmpdir(), "pi-hermes-test-"));
  });
  afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

  it("requires a local target and rejects values that can be parsed as SSH options", async () => {
    await expect(loadHermesSshTarget(dir)).rejects.toThrow("not configured");
    const path = join(dir, "hermes.local.json");
    await writeFile(path, JSON.stringify({ sshTarget: "-oRemoteCommand=abc" }));
    await expect(loadHermesSshTarget(dir)).rejects.toThrow("Invalid hermes.local.json");
    await writeFile(path, JSON.stringify({ sshTarget: "anvil@hermes.example.test" }));
    await expect(loadHermesSshTarget(dir)).resolves.toBe("anvil@hermes.example.test");
  });

  it("passes only the configured target and fixed command in argv and sends the literal prompt on stdin", async () => {
    execFile.mockImplementation((_cmd, _args, _options, done) => {
      done(null, "Hermes said hello.\n");
      return { stdin };
    });
    const prompt = `--option-like\n'quoted' $(printf oops) \\ café\n`;
    const signal = new AbortController().signal;
    await expect(askHermesOverSsh("hermes-home", prompt, signal)).resolves.toBe("Hermes said hello.");
    const [cmd, args, options] = execFile.mock.calls[0];
    expect(cmd).toBe("ssh");
    expect(args).toEqual(expect.arrayContaining(["BatchMode=yes", "StrictHostKeyChecking=yes", "ForwardAgent=no"]));
    expect(args.at(-2)).toBe("hermes-home");
    expect(args.at(-1)).toContain("/usr/local/bin/hermes");
    expect(args.join(" ")).not.toContain("printf oops");
    expect(options).toMatchObject({ signal, timeout: HERMES_TIMEOUT_MS, maxBuffer: 64 * 1024 });
    expect(stdin.end).toHaveBeenCalledExactlyOnceWith(prompt, "utf8");
  });

  it("rejects invalid prompt bytes and pre-cancelled calls without connecting", async () => {
    await expect(askHermesOverSsh("hermes-home", "界".repeat(6000))).rejects.toThrow("16 KiB");
    await expect(askHermesOverSsh("hermes-home", "a\0b")).rejects.toThrow("NUL");
    await expect(askHermesOverSsh("hermes-home", "hello", AbortSignal.abort())).rejects.toThrow("before connecting");
    expect(execFile).not.toHaveBeenCalled();
  });

  it("reports transport failure without returning diagnostics or retrying", async () => {
    execFile.mockImplementation((_cmd, _args, _options, done) => {
      done(Object.assign(new Error("private diagnostic"), { code: 255 }), "partial reply", "private stderr");
      return { stdin };
    });
    await expect(askHermesOverSsh("hermes-home", "hello")).rejects.toThrow(/^Hermes SSH failed\..*do not retry automatically\.$/);
    expect(execFile).toHaveBeenCalledTimes(1);
  });
});
