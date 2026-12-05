import { spawn, spawnSync } from "node:child_process";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error The adapter must also run as plain Node outside the Pi profile.
import { runPiAdapter } from "../../../../scripts/t3-pi.mjs";

const adapter = fileURLToPath(new URL("../../../../scripts/t3-pi.mjs", import.meta.url));
const roots: string[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});
async function fixtureRoot() {
  const root = await mkdtemp(join(tmpdir(), "T3 Pi adapter ")); roots.push(root); return root;
}
const runtimeLink = (profile: string) => join(profile, "node_modules", "@earendil-works", "pi-coding-agent");
async function fixturePackage(path: string, source: string) {
  await mkdir(path, { recursive: true });
  await writeFile(join(path, "package.json"), JSON.stringify({ bin: { pi: "fake Pi entry.mjs" } }));
  await writeFile(join(path, "fake Pi entry.mjs"), source);
}

describe("T3 provider maintenance", () => {
  it("handles T3's native update argv using the shared installation/link-refresh pass", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const release = vi.fn().mockResolvedValue(undefined), lock = vi.fn().mockResolvedValue(release);
    const update = vi.fn().mockResolvedValue({ installed: true, linked: true, version: "2.0.0" });
    const profile = await fixtureRoot();
    await expect(runPiAdapter(["update", "--self"], { env: { PI_CODING_AGENT_DIR: profile }, lock, update })).resolves.toEqual({ code: 0, signal: null });
    expect(update).toHaveBeenCalledOnce();
    expect(update.mock.calls[0][0].env.PI_CODING_AGENT_DIR).toBe(profile);
    expect(release).toHaveBeenCalledOnce();
  });
  it("reports a failed link refresh as update failure and releases the shared lock", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const release = vi.fn().mockResolvedValue(undefined);
    await expect(runPiAdapter(["update", "--self"], {
      lock: async () => release,
      update: async () => ({ installed: true, linked: false, error: "link refresh failed" }),
    })).rejects.toThrow("link refresh failed");
    expect(release).toHaveBeenCalledOnce();
  });
});

describe("installed Pi resolution", () => {
  it("uses the refreshed profile link on the next launch without relying on PATH", async () => {
    const root = await fixtureRoot(), profile = join(root, "profile"), link = runtimeLink(profile);
    const env = { ...process.env, PATH: "", PI_CODING_AGENT_DIR: profile };
    await mkdir(dirname(link), { recursive: true });
    for (const version of ["1.0.0", "2.0.0"]) {
      const target = join(root, version);
      await fixturePackage(target, `console.log(${JSON.stringify(version)});`);
      await symlink(target, link, process.platform === "win32" ? "junction" : "dir");
      const result = spawnSync(process.execPath, [adapter, "--version"], { env, encoding: "utf8", timeout: 5000 });
      expect(result.stderr).toBe("");
      expect(result.status).toBe(0);
      expect(result.stdout.trim()).toBe(version);
      await rm(link);
    }
  });
  it("points to the profile link repair when the runtime is missing", async () => {
    const profile = await fixtureRoot();
    await expect(runPiAdapter(["--version"], { env: { PI_CODING_AGENT_DIR: profile } }))
      .rejects.toThrow("scripts/pi-deps-link-setup --profile default");
  });
});

describe("Pi process boundary", () => {
  it.each([0, 7])("forwards argv, RPC streams, cwd, T3 environment and exit code %s", async exitCode => {
    const root = await fixtureRoot(), cwd = join(root, "workspace with spaces");
    await mkdir(cwd);
    await fixturePackage(runtimeLink(root), `
      let input = "";
      process.stdin.setEncoding("utf8");
      process.stdin.on("data", chunk => { input += chunk; });
      process.stdin.on("end", () => {
        console.log(JSON.stringify({ args: process.argv.slice(2), input, cwd: process.cwd(),
          marker: process.env.T3_PI_MCP_EXTENSION_PATH, profile: process.env.PI_CODING_AGENT_DIR }));
        console.error("fixture diagnostic");
        process.exitCode = ${exitCode};
      });
    `);
    const args = ["--mode", "rpc", "--extension", 'path with spaces & "quotes" $literal é', "update", "--self", "extra"];
    const input = '{"id":"state","type":"get_state"}\n';
    const child = spawn(process.execPath, [adapter, ...args], {
      cwd, env: { ...process.env, T3_PI_MCP_EXTENSION_PATH: "T3 fixture", PI_CODING_AGENT_DIR: root },
      stdio: ["pipe", "pipe", "pipe"], windowsHide: true,
    });
    let stdout = "", stderr = "";
    child.stdout.on("data", chunk => { stdout += chunk; });
    child.stderr.on("data", chunk => { stderr += chunk; });
    child.stdin.end(input);
    const code = await new Promise<number | null>((accept, reject) => { child.once("error", reject); child.once("close", accept); });
    expect(code).toBe(exitCode);
    expect(JSON.parse(stdout)).toEqual({ args, input, cwd, marker: "T3 fixture", profile: root });
    expect(stderr.trim()).toBe("fixture diagnostic");
  });
});
