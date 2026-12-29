import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { getAgentDir } from "./core/json-file.js";
import { BrowserControlError } from "./core/browser-control.js";

export type BrowserDriverLock = { release(): void };

export function getBrowserDriverLockPath(): string {
	return path.join(getAgentDir(), "browser", "driver.lock");
}

function pidAlive(pid: number): boolean {
	try { process.kill(pid, 0); return true; }
	catch (error) { return (error as NodeJS.ErrnoException).code === "EPERM"; }
}

/** Only one process on this machine (Pi session or MCP server) may drive the browser at a time.
 * Taken synchronously on the first browser call and released on shutdown. A lock left by a dead process is reclaimed. */
export function acquireBrowserDriverLock(driver: string, lockPath = getBrowserDriverLockPath()): BrowserDriverLock {
	fs.mkdirSync(path.dirname(lockPath), { recursive: true });
	const token = randomUUID();
	const record = JSON.stringify({ pid: process.pid, driver, token, startedAt: new Date().toISOString() });
	for (let attempt = 0; attempt < 3; attempt++) {
		try {
			const fd = fs.openSync(lockPath, "wx", 0o600);
			try { fs.writeSync(fd, record); } finally { fs.closeSync(fd); }
			let released = false;
			const release = () => {
				if (released) return;
				released = true;
				try {
					const current = JSON.parse(fs.readFileSync(lockPath, "utf8")) as { token?: string };
					if (current.token === token) fs.rmSync(lockPath, { force: true });
				} catch { /* already gone */ }
			};
			process.once("exit", release);
			return { release };
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
			let holder: { pid?: number; driver?: string } = {};
			try { holder = JSON.parse(fs.readFileSync(lockPath, "utf8")); } catch { /* partial or unreadable */ }
			if (holder.pid === process.pid) return { release: () => {} };
			if (typeof holder.pid === "number" && pidAlive(holder.pid)) {
				throw new BrowserControlError("browser_in_use", `The browser on this machine is in use by another session (${holder.driver ?? "unknown driver"}, pid ${holder.pid}). Finish or close that session, then retry.`);
			}
			if (typeof holder.pid !== "number") {
				let age = 0;
				try { age = Date.now() - fs.statSync(lockPath).mtimeMs; } catch { /* gone */ }
				if (age < 5_000) throw new BrowserControlError("browser_in_use", "The browser driver lock is being updated by another session. Retry shortly.");
			}
			fs.rmSync(lockPath, { force: true });
		}
	}
	throw new BrowserControlError("browser_in_use", "Could not acquire the browser driver lock.");
}
