import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import "../core/browser-control.ts";
import { linuxDisplay, resolveLinuxBraveBinary } from "../core/browser-runtime.ts";

const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true }); });

describe("Linux Brave binary resolution", () => {
	it("resolves the apt launcher symlink and shell wrapper to the real brave binary", () => {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), "brave-linux-"));
		dirs.push(root);
		const opt = path.join(root, "opt");
		const bin = path.join(root, "bin");
		fs.mkdirSync(opt); fs.mkdirSync(bin);
		fs.writeFileSync(path.join(opt, "brave"), "\x7fELF binary", { mode: 0o755 });
		fs.writeFileSync(path.join(opt, "brave-browser"), "#!/bin/bash\n\"$HERE/brave\" \"$@\" || true\n", { mode: 0o755 });
		fs.symlinkSync(path.join(opt, "brave-browser"), path.join(bin, "brave-browser-stable"));
		fs.symlinkSync(path.join(bin, "brave-browser-stable"), path.join(bin, "brave-browser"));
		expect(resolveLinuxBraveBinary(path.join(bin, "brave-browser"))).toBe(fs.realpathSync(path.join(opt, "brave")));
	});

	it("keeps a real binary unchanged and tolerates a missing path", () => {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), "brave-linux-"));
		dirs.push(root);
		const binary = path.join(root, "brave");
		fs.writeFileSync(binary, "\x7fELF", { mode: 0o755 });
		expect(resolveLinuxBraveBinary(binary)).toBe(fs.realpathSync(binary));
		expect(resolveLinuxBraveBinary(path.join(root, "missing"))).toBe(path.join(root, "missing"));
	});
});

describe("Linux display selection", () => {
	it("uses the Xvfb display only on Linux without DISPLAY", () => {
		expect(linuxDisplay({}, "linux")).toBe(":99");
		expect(linuxDisplay({ BROWSER_DISPLAY: ":77" }, "linux")).toBe(":77");
		expect(linuxDisplay({ DISPLAY: ":0" }, "linux")).toBeUndefined();
		expect(linuxDisplay({}, "win32")).toBeUndefined();
	});
});

describe("Linux cmdline parsing", () => {
	it("reads flags from a space-joined Chromium process title", async () => {
		if (process.platform !== "linux") return;
		const { spawn } = await import("node:child_process");
		const { createProcessAdapter } = await import("../core/browser-runtime.ts");
		const child = spawn(process.execPath, ["-e", "process.title = '/opt/brave.com/brave/brave --remote-debugging-port=9333 --user-data-dir=/tmp/x --profile-directory=Pi --pi-launch-marker=abc'; setTimeout(() => {}, 15000)"], { stdio: "ignore" });
		try {
			await new Promise((r) => setTimeout(r, 800));
			const info = await createProcessAdapter("linux").inspect(child.pid!);
			expect(info?.marker).toBe("abc");
			expect(info?.port).toBe("9333");
			expect(info?.profileDirectory).toBe("Pi");
		} finally { child.kill(); }
	});
});
