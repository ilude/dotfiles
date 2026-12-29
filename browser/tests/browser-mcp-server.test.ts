import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const repo = fileURLToPath(new URL("../..", import.meta.url));
const profileRequire = createRequire(path.join(repo, "pi/profiles/default/package.json"));
const homes: string[] = [];
const children: ChildProcessWithoutNullStreams[] = [];

function home(): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "browser-mcp-"));
	homes.push(dir);
	return dir;
}

function startServer(browserHome: string): ChildProcessWithoutNullStreams {
	const child = spawn(process.execPath, [path.join(repo, "pi/profiles/default/node_modules/tsx/dist/cli.mjs"), path.join(repo, "browser/mcp-server.ts")], {
		cwd: repo,
		stdio: ["pipe", "pipe", "pipe"],
		env: { ...process.env, BROWSER_HOME: browserHome },
	}) as ChildProcessWithoutNullStreams;
	children.push(child);
	return child;
}

function rpc(child: ChildProcessWithoutNullStreams) {
	let buffer = "";
	let nextId = 0;
	const pending = new Map<number, (message: any) => void>();
	child.stdout.on("data", (chunk) => {
		buffer += chunk;
		let index: number;
		while ((index = buffer.indexOf("\n")) >= 0) {
			const line = buffer.slice(0, index).trim();
			buffer = buffer.slice(index + 1);
			if (!line) continue;
			const message = JSON.parse(line);
			if (message.id !== undefined && pending.has(message.id)) { pending.get(message.id)!(message); pending.delete(message.id); }
		}
	});
	const call = (method: string, params: unknown = {}) => new Promise<any>((resolve) => {
		const id = ++nextId;
		pending.set(id, resolve);
		child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
	});
	return {
		async init() {
			await call("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } });
			child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
		},
		call,
	};
}

afterEach(async () => {
	for (const child of children.splice(0)) { if (child.exitCode === null) { child.kill(); await new Promise((r) => child.on("exit", r)); } }
	for (const dir of homes.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe("brave-local MCP server", () => {
	it("exposes only browser_session, browser_page and browser_setup", async () => {
		const child = startServer(home());
		const client = rpc(child);
		await client.init();
		const list = await client.call("tools/list");
		expect(list.result.tools.map((tool: { name: string }) => tool.name).sort()).toEqual(["browser_page", "browser_session", "browser_setup"]);
		const page = list.result.tools.find((tool: { name: string }) => tool.name === "browser_page");
		const actions: string[] = page.inputSchema.properties.action.enum;
		for (const forbidden of ["evaluate", "eval", "cookies", "storage"]) expect(actions).not.toContain(forbidden);
	});

	it("reports status and rejects a stale session ID", async () => {
		const child = startServer(home());
		const client = rpc(child);
		await client.init();
		const status = await client.call("tools/call", { name: "browser_session", arguments: { action: "status" } });
		expect(status.result.isError).not.toBe(true);
		expect(status.result.structuredContent.state.session).toBe("absent");
		const stale = await client.call("tools/call", { name: "browser_page", arguments: { action: "snapshot", session_id: "stale", target_id: "x" } });
		expect(stale.result.isError).toBe(true);
		expect(stale.result.content[0].text).toMatch(/session_mismatch/);
		const unknown = await client.call("tools/call", { name: "browser_evaluate", arguments: {} });
		expect(unknown.result?.isError ?? Boolean(unknown.error)).toBe(true);
	});

	it("refuses to drive the browser while another live driver holds the lock, and releases it on exit", async () => {
		const browserHome = home();
		const first = startServer(browserHome);
		const a = rpc(first);
		await a.init();
		await a.call("tools/call", { name: "browser_session", arguments: { action: "status" } });
		const lockFile = path.join(browserHome, "browser", "driver.lock");
		expect(fs.existsSync(lockFile)).toBe(true);

		const second = startServer(browserHome);
		const b = rpc(second);
		await b.init();
		const busy = await b.call("tools/call", { name: "browser_session", arguments: { action: "status" } });
		expect(busy.result.isError).toBe(true);
		expect(busy.result.content[0].text).toMatch(/browser_in_use/);

		first.stdin.end();
		await new Promise((r) => first.on("exit", r));
		expect(fs.existsSync(lockFile)).toBe(false);
		const retry = await b.call("tools/call", { name: "browser_session", arguments: { action: "status" } });
		expect(retry.result.isError).not.toBe(true);
	});
});

void profileRequire;
