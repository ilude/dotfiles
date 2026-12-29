import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { afterEach, describe, expect, it } from "vitest";
import { acquireBrowserDriverLock } from "../lock.ts";

const dirs: string[] = [];
function lockPath(): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "browser-lock-"));
	dirs.push(dir);
	return path.join(dir, "driver.lock");
}
afterEach(() => { for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true }); });

describe("browser driver lock", () => {
	it("lets one driver hold the lock and release it", () => {
		const file = lockPath();
		const held = acquireBrowserDriverLock("mcp", file);
		expect(fs.existsSync(file)).toBe(true);
		held.release();
		expect(fs.existsSync(file)).toBe(false);
	});

	it("is reentrant within the same process", () => {
		const file = lockPath();
		const held = acquireBrowserDriverLock("pi", file);
		expect(() => acquireBrowserDriverLock("pi", file)).not.toThrow();
		held.release();
	});

	it("refuses a second live driver with browser_in_use", async () => {
		const file = lockPath();
		const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 20000)"], { stdio: "ignore" });
		try {
			fs.writeFileSync(file, JSON.stringify({ pid: child.pid, driver: "mcp", token: "other" }));
			expect(() => acquireBrowserDriverLock("pi", file)).toThrowError(expect.objectContaining({ code: "browser_in_use" }));
			expect(JSON.parse(fs.readFileSync(file, "utf8")).token).toBe("other");
		} finally { child.kill(); }
	});

	it("reclaims a lock left by a dead process", async () => {
		const file = lockPath();
		const child = spawn(process.execPath, ["-e", ""], { stdio: "ignore" });
		await new Promise((resolve) => child.on("exit", resolve));
		fs.writeFileSync(file, JSON.stringify({ pid: child.pid, driver: "mcp", token: "stale" }));
		const held = acquireBrowserDriverLock("pi", file);
		expect(JSON.parse(fs.readFileSync(file, "utf8")).pid).toBe(process.pid);
		held.release();
	});

	it("does not remove a lock that another driver replaced", () => {
		const file = lockPath();
		const held = acquireBrowserDriverLock("pi", file);
		fs.writeFileSync(file, JSON.stringify({ pid: process.pid, driver: "mcp", token: "replacement" }));
		held.release();
		expect(fs.existsSync(file)).toBe(true);
	});
});
