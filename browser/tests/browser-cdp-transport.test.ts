import http from "node:http";
import fs from "node:fs";
import * as browserControl from "../core/browser-control.js";
import { createHash } from "node:crypto";
import type { Duplex } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BrowserCdpTransport, CdpConnection, type CdpEvent } from "../core/browser-cdp-transport.js";
import { BrowserRuntime, processMatches, windowsCreationTime, type ProcessAdapter, type ProcessInfo } from "../core/browser-runtime.js";
import type { BrowserSessionState } from "../core/browser-control.js";
import { browserDom } from "./helpers/browser-dom.js";

interface WireCommand { id: number; method: string; params: Record<string, unknown>; sessionId?: string }
const cleanup: Array<() => void | Promise<void>> = [];
afterEach(async () => { for (const close of cleanup.splice(0).reverse()) await close(); vi.restoreAllMocks(); });

/** Minimal local RFC6455 server: real native WebSocket framing, no mocked CDP commands/events. */
async function fixture() {
	const sockets = new Set<Duplex>();
	const commands: WireCommand[] = [];
	let active: Duplex | undefined;
	let upgrades = 0;
	let handler: ((command: WireCommand) => boolean | void) | undefined;
	const send = (message: unknown) => {
		const payload = Buffer.from(JSON.stringify(message));
		const header = Buffer.alloc(payload.length < 126 ? 2 : 4);
		header[0] = 0x81;
		if (payload.length < 126) header[1] = payload.length; else { header[1] = 126; header.writeUInt16BE(payload.length, 2); }
		active?.write(Buffer.concat([header, payload]));
	};
	const server = http.createServer((_req, res) => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ webSocketDebuggerUrl: endpoint })); });
	server.on("upgrade", (request, socket) => {
		active = socket; sockets.add(socket); upgrades++;
		const accept = createHash("sha1").update(`${request.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64");
		socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
		let buffer = Buffer.alloc(0);
		socket.on("data", (chunk: Buffer) => {
			buffer = Buffer.concat([buffer, chunk]);
			while (buffer.length >= 2) {
				const opcode = buffer[0]! & 15, masked = (buffer[1]! & 128) !== 0;
				let length = buffer[1]! & 127, offset = 2;
				if (length === 126) { if (buffer.length < 4) return; length = buffer.readUInt16BE(2); offset = 4; }
				if (length === 127) throw new Error("Fixture messages must be bounded.");
				const needed = offset + (masked ? 4 : 0) + length;
				if (buffer.length < needed) return;
				const mask = masked ? buffer.subarray(offset, offset + 4) : undefined;
				if (masked) offset += 4;
				const body = Buffer.from(buffer.subarray(offset, offset + length));
				if (mask) for (let index = 0; index < body.length; index++) body[index] = body[index]! ^ mask[index % 4]!;
				buffer = buffer.subarray(needed);
				if (opcode === 8) { socket.end(Buffer.from([0x88, 0])); return; }
				if (opcode !== 1) continue;
				const command = JSON.parse(body.toString()) as WireCommand;
				commands.push(command);
				if (handler?.(command)) continue;
				if (command.method === "Target.autoAttachRelated") {
					send({ method: "Target.attachedToTarget", params: { sessionId: `session-${command.params.targetId}`, waitingForDebugger: false, targetInfo: { targetId: command.params.targetId, type: "page", url: "https://task.example/" } } });
				}
				const result = command.method === "Page.getFrameTree" ? { frameTree: { frame: { id: `frame-${command.sessionId}`, url: "https://task.example/", securityOrigin: "https://task.example", loaderId: "loader-1" }, childFrames: [{ frame: { id: "login-frame", parentId: `frame-${command.sessionId}`, url: "https://login.example/", securityOrigin: "https://login.example", loaderId: "loader-2" } }] } } : command.method === "Target.createTarget" ? { targetId: "new-blank" } : { echoed: command.params };
				send({ id: command.id, ...(command.sessionId ? { sessionId: command.sessionId } : {}), result });
			}
		});
		socket.on("close", () => sockets.delete(socket));
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	const address = server.address();
	if (!address || typeof address === "string") throw new Error("No fixture address.");
	const port = address.port;
	const endpoint = `ws://127.0.0.1:${port}/devtools/browser/synthetic`;
	cleanup.push(async () => { for (const socket of sockets) socket.destroy(); server.closeAllConnections(); await new Promise<void>((resolve) => server.close(() => resolve())); });
	return { port, endpoint, commands, send, setHandler: (value: typeof handler) => { handler = value; }, disconnect: () => active?.destroy(), upgrades: () => upgrades };
}

function state(port: number): BrowserSessionState {
	return { version: 1, sessionId: "browser-session", sessionMode: "attached", profileMode: "real", cdpPort: port, pid: 42, processStartTime: "start", executablePath: "/synthetic/brave", userDataDir: "/synthetic/profile", profileDirectory: "Profile 1", extensionMode: "enabled", extensionsExpected: false, comparisonGeneration: 0 };
}
function processInfo(saved: BrowserSessionState): ProcessInfo {
	return { pid: saved.pid, parentPid: 0, creationTime: saved.processStartTime, executablePath: saved.executablePath, userDataDir: saved.userDataDir, profileDirectory: saved.profileDirectory, port: String(saved.cdpPort), remoteDebuggingAddress: "127.0.0.1" };
}
async function waitFor(predicate: () => boolean) { await vi.waitFor(() => expect(predicate()).toBe(true), { timeout: 10_000, interval: 5 }); }

async function managedFixture(register?: Parameters<typeof BrowserCdpTransport.connect>[1]["register"], signal?: AbortSignal) {
	const wire = await fixture(), saved = state(wire.port);
	let current: BrowserSessionState | undefined = saved;
	let info: ProcessInfo | undefined = processInfo(saved);
	const processes: ProcessAdapter = { inspect: vi.fn(async () => info), list: vi.fn(async () => info ? [info] : []), terminate: vi.fn(async () => {}) };
	// Strict per-command inspection here; the reuse window has its own focused test.
	const runtime = new BrowserRuntime(processes, () => current, 0);
	const registrations: string[] = [];
	const transport = await runtime.connectTransport(saved, { signal, register: register ?? (async ({ target, command }) => { registrations.push(target.targetId); await command("Fetch.enable", { patterns: [{ urlPattern: "*" }] }); }) });
	cleanup.push(() => runtime.disposeTransport());
	return { wire, saved, transport, runtime, processes, registrations, replaceState: (value: typeof current) => { current = value; }, replaceProcess: (value: typeof info) => { info = value; } };
}

async function pageFixture(overrides: Partial<BrowserSessionState> = {}) {
	const wire = await fixture(), saved = { ...state(wire.port), ...overrides };
	const info = { ...processInfo(saved), marker: saved.launchMarker };
	const runtime = new BrowserRuntime({ inspect: async () => info, list: async () => [info], terminate: async () => {} }, () => saved, 0);
	const pages = new browserControl.BrowserPageProtocol({ runtime });
	cleanup.push(() => pages.dispose());
	await pages.select(saved, "root");
	const context = (id: number, target = "root") => wire.send({ method: "Runtime.executionContextCreated", sessionId: `session-${target}`, params: { context: { id, origin: "https://task.example", auxData: { frameId: `frame-session-${target}`, isDefault: true } } } });
	context(10);
	await pages.select(saved, "root"); // Wait for the context event on the same wire.
	return { wire, saved, pages, context };
}

describe("exact-tab page actions", () => {
	it("checks navigation replies and uses only the requested tab's history and reload", async () => {
		const { wire, pages, saved } = await pageFixture();
		wire.setHandler(command => {
			const result = command.method === "Page.navigate" ? { errorText: "secret-bearing failure" }
				: command.method === "Page.getNavigationHistory" ? { currentIndex: 1, entries: [{ id: 15 }, { id: 20 }, { id: 25 }] } : undefined;
			if (!result) return false;
			wire.send({ id: command.id, sessionId: command.sessionId, result }); return true;
		});
		await expect(pages.open(saved, "https://task.example/failed")).rejects.toMatchObject({ code: "navigation_failed", message: "Brave could not navigate to the requested URL." });
		await expect(pages.navigate(saved, "root", "navigate", "https://task.example/failed")).rejects.toMatchObject({ code: "navigation_failed" });
		await pages.navigate(saved, "root", "back");
		await pages.navigate(saved, "root", "forward");
		await pages.navigate(saved, "root", "reload");
		expect(wire.commands.filter(command => command.method === "Page.navigateToHistoryEntry").map(command => [command.sessionId, command.params.entryId])).toEqual([["session-root", 15], ["session-root", 25]]);
		expect(wire.commands).toContainEqual(expect.objectContaining({ sessionId: "session-root", method: "Page.reload" }));
	});

	it("waits through a discarded execution context and observes only the exact restored document", async () => {
		const { wire, pages, saved, context } = await pageFixture();
		let evaluations = 0;
		wire.setHandler(command => {
			if (command.method !== "Runtime.evaluate") return false;
			if (++evaluations === 1) {
				wire.send({ id: command.id, sessionId: command.sessionId, error: { code: -32000, message: "Cannot find context with specified id" } });
				wire.send({ method: "Runtime.executionContextsCleared", sessionId: "session-root", params: {} });
				context(21);
				wire.send({ method: "Page.frameNavigated", sessionId: "session-root", params: { type: "BackForwardCacheRestore", frame: { id: "frame-session-root", url: "https://task.example/restored", securityOrigin: "https://task.example", loaderId: "restored-loader" } } });
			} else wire.send({ id: command.id, sessionId: command.sessionId, result: { result: { value: "ready" } } });
			return true;
		});
		await pages.wait(saved, "root", { text: "restored" }, undefined, 1500);
		expect(wire.commands.filter(command => command.method === "Runtime.evaluate").map(command => [command.sessionId, command.params.contextId])).toEqual([["session-root", 10], ["session-root", 21]]);
	});

	it("waits for visible text on the exact tab and only resolves after a transparent ancestor is shown", async () => {
		const { wire, pages, saved } = await pageFixture();
		const dom = browserDom('<div id="hidden" style="opacity: 0"><span>Now</span> <b>ready</b></div><p>Page loaded</p>');
		const { document } = dom.window;
		// Chromium innerText includes transparent text. Supply that and synthetic
		// text range geometry; run the real wait predicate and CDP polling loop.
		Object.defineProperty(document.body, "innerText", { value: "Now ready\n\nPage loaded" });
		Object.defineProperty(dom.window.Range.prototype, "getClientRects", { value: () => [{}] });
		const results: unknown[] = [];
		wire.setHandler(command => {
			if (command.method !== "Runtime.evaluate") return false;
			expect(command.sessionId).toBe("session-root");
			expect(command.params.contextId).toBe(10);
			const value = dom.evaluate(String(command.params.expression));
			results.push(value);
			wire.send({ id: command.id, sessionId: command.sessionId, result: { result: { value } } });
			return true;
		});
		await expect(pages.wait(saved, "root", { text: "Page loaded" })).resolves.toBeUndefined();
		await expect(pages.wait(saved, "root", { text: "Now ready" }, undefined, 300)).rejects.toMatchObject({ code: "wait_timeout" });
		expect(results.slice(1).length).toBeGreaterThan(0);
		expect(results.slice(1).every(result => result === "pending")).toBe(true);
		const before = results.length;
		const wait = pages.wait(saved, "root", { text: "Now ready" }, undefined, 1500);
		await waitFor(() => results.length > before);
		expect(results[before]).toBe("pending");
		document.querySelector<HTMLElement>("#hidden")!.style.opacity = "1";
		await expect(wait).resolves.toBeUndefined();
		expect(results.at(-1)).toBe("ready");
	});

	it("retargets a shadow select's input event once and keeps change in the shadow tree", async () => {
		const { wire, pages, saved } = await pageFixture();
		const dom = browserDom('<div id="host"></div>');
		const { document } = dom.window;
		const host = document.querySelector("#host")!;
		const root = host.attachShadow({ mode: "open" });
		root.innerHTML = '<select><option value="a">A</option><option value="b">B</option></select>';
		const select = root.querySelector("select")!;
		const input = vi.fn(), change = vi.fn(), outerChange = vi.fn();
		document.addEventListener("input", event => input(event.target, event.isTrusted));
		select.addEventListener("change", change);
		document.addEventListener("change", outerChange);
		wire.setHandler(command => {
			const result = command.method === "Page.createIsolatedWorld" ? { executionContextId: 11 }
				: command.method === "Runtime.evaluate" ? { result: { value: dom.evaluate(String(command.params.expression)) } }
				: undefined;
			if (!result) return false;
			wire.send({ id: command.id, sessionId: command.sessionId, result });
			return true;
		});
		const snapshot = await pages.snapshot(saved, "root");
		const control = snapshot.text.split("\n").find(line => line.startsWith("[control] "))!;
		const ref = JSON.parse(control.slice(10)).ref;
		await pages.form(saved, "root", undefined, "select_option", "b", "value", undefined, undefined, undefined, ref);
		await pages.form(saved, "root", undefined, "select_option", "b", "value", undefined, undefined, undefined, ref);
		expect(select.value).toBe("b");
		expect(input).toHaveBeenCalledExactlyOnceWith(host, false);
		expect(change).toHaveBeenCalledOnce();
		expect(outerChange).not.toHaveBeenCalled();
	});

	it("stops a wait on cancellation or exact-tab detach without replaying the action on another tab", async () => {
		const { wire, pages, saved } = await pageFixture();
		wire.setHandler((command) => command.method === "Runtime.evaluate");
		const abort = new AbortController();
		const cancelled = expect(pages.wait(saved, "root", { selector: "#ready" }, abort.signal)).rejects.toMatchObject({ code: "cancelled" });
		await waitFor(() => wire.commands.filter(command => command.method === "Runtime.evaluate").length === 1);
		abort.abort(); await cancelled;
		const detached = expect(pages.wait(saved, "root", { text: "ready" })).rejects.toMatchObject({ code: "target_missing" });
		await waitFor(() => wire.commands.filter(command => command.method === "Runtime.evaluate").length === 2);
		wire.send({ method: "Target.detachedFromTarget", params: { sessionId: "session-root" } });
		await detached;
		expect(wire.commands.filter(command => command.method === "Target.autoAttachRelated")).toHaveLength(1);
	});

	it("requires the observed dialog ID on the same tab and excludes default prompt values", async () => {
		const { wire, pages, saved } = await pageFixture();
		wire.send({ method: "Page.javascriptDialogOpening", sessionId: "session-root", params: { type: "prompt", message: "Fixture question", defaultPrompt: "unreported value" } });
		await expect(pages.dialog(saved, "other")).rejects.toMatchObject({ code: "dialog_missing" });
		const dialog = await pages.dialog(saved, "root");
		expect(dialog).toEqual({ id: expect.any(String), message: "Fixture question", type: "prompt" });
		await expect(pages.dialog(saved, "root", "accept", "stale", "answer")).rejects.toMatchObject({ code: "dialog_stale" });
		expect(wire.commands.some(command => command.method === "Page.handleJavaScriptDialog")).toBe(false);
		await pages.dialog(saved, "root", "accept", dialog.id, "answer");
		expect(wire.commands).toContainEqual(expect.objectContaining({ sessionId: "session-root", method: "Page.handleJavaScriptDialog", params: { accept: true, promptText: "answer" } }));
	});

	it("bounds opt-in diagnostics to one tab and projects no page-controlled messages or URLs", async () => {
		const { wire, pages, saved } = await pageFixture();
		await pages.diagnostics(saved, "root");
		await pages.diagnostics(saved, "other");
		for (let i = 0; i < 52; i++) wire.send({ method: "Runtime.consoleAPICalled", sessionId: "session-root", params: { type: "error", args: [{ value: "sensitive" }] } });
		wire.send({ method: "Network.responseReceived", sessionId: "session-root", params: { response: { status: 503, url: "https://task.example/?token=sensitive" } } });
		await pages.select(saved, "root");
		const results = await pages.diagnostics(saved, "root");
		expect(results).toEqual({ events: [...Array(49).fill({ kind: "console", level: "error" }), { kind: "http_error", status: 503 }], dropped: 3 });
		expect(await pages.diagnostics(saved, "other")).toEqual({ events: [], dropped: 0 });
	});

	it("observes native downloads without accepting unknown GUIDs or sharing paths across tabs", async () => {
		const directory = fs.realpathSync(process.cwd());
		const { wire, pages, saved } = await pageFixture({ sessionMode: "owned", profileMode: "isolated", launchMarker: "marker", downloadDirectory: directory });
		const id = "fe588d96-846f-4024-a2d5-09121d122312", canceled = "fe588d96-846f-4024-a2d5-09121d122313";
		await pages.downloads(saved, "root");
		await pages.downloads(saved, "other");
		const begin = (guid: string, frameId: string) => wire.send({ method: "Browser.downloadWillBegin", params: { guid, frameId, url: "https://task.example/?token=sensitive" } });
		const finish = (guid: string, state: string) => wire.send({ method: "Browser.downloadProgress", params: { guid, state, filePath: `${directory}/fixture (1).txt` } });
		begin(id, "unmanaged"); finish(id, "completed");
		await pages.select(saved, "root");
		expect(await pages.downloads(saved, "root")).toEqual([]);
		begin(id, "frame-session-root"); finish(id, "completed");
		begin(canceled, "frame-session-root"); finish(canceled, "canceled");
		await pages.select(saved, "root");
		expect(await pages.downloads(saved, "root")).toEqual([{ id, state: "completed", path: `${directory}/fixture (1).txt` }, { id: canceled, state: "canceled" }]);
		expect(await pages.downloads(saved, "other")).toEqual([]);
		expect(wire.commands).toContainEqual(expect.objectContaining({ method: "Browser.setDownloadBehavior", params: { behavior: "default", eventsEnabled: true } }));
	});
});

describe("persistent CDP wire", () => {
	it("multiplexes concurrent real commands and events on one persistent socket", async () => {
		const wire = await fixture();
		const connection = new CdpConnection(wire.endpoint);
		cleanup.push(() => connection.close());
		const events: CdpEvent[] = [];
		connection.onEvent((event) => events.push(event));
		const results = await Promise.all([connection.command("Network.enable", { a: 1 }, "exact-session"), connection.command("Runtime.enable", { b: 2 }, "exact-session")]);
		expect(results).toEqual([{ echoed: { a: 1 } }, { echoed: { b: 2 } }]);
		wire.send({ method: "Fetch.requestPaused", sessionId: "exact-session", params: { requestId: "request-1", frameId: "frame-1" } });
		await waitFor(() => events.length === 1);
		expect(events[0]).toMatchObject({ method: "Fetch.requestPaused", sessionId: "exact-session", params: { frameId: "frame-1" } });
		expect(wire.upgrades()).toBe(1);
	});

	it("cancels one pending command, ignores its late reply, and keeps the socket usable", async () => {
		const wire = await fixture();
		wire.setHandler((command) => command.method === "slow");
		const connection = new CdpConnection(wire.endpoint); cleanup.push(() => connection.close());
		const abort = new AbortController();
		const slow = connection.command("slow", {}, "s", { signal: abort.signal });
		const rejected = expect(slow).rejects.toMatchObject({ code: "cancelled" });
		await waitFor(() => wire.commands.length === 1); abort.abort(); await rejected;
		const command = wire.commands[0]!;
		wire.send({ id: command.id, sessionId: "s", result: { late: true } });
		expect(await connection.command("fast", {}, "s")).toEqual({ echoed: {} });
		expect(wire.upgrades()).toBe(1);
	});

	it("rejects pending work on disconnect, refuses reconnect, and bounds timeouts", async () => {
		const wire = await fixture(); wire.setHandler(() => true);
		const connection = new CdpConnection(wire.endpoint); cleanup.push(() => connection.close());
		await expect(connection.command("timeout", {}, undefined, { timeoutMs: 20 })).rejects.toMatchObject({ code: "cdp_timeout" });
		const pending = connection.command("pending");
		const rejected = expect(pending).rejects.toMatchObject({ code: "cdp_disconnected" });
		await waitFor(() => wire.commands.length === 2); wire.disconnect(); await rejected;
		await expect(connection.command("after-close")).rejects.toMatchObject({ code: "cdp_disconnected" });
		expect(wire.upgrades()).toBe(1);
	});

	it("sanitizes CDP errors instead of returning raw page/secret strings", async () => {
		const wire = await fixture(); wire.setHandler((command) => { wire.send({ id: command.id, error: { message: "synthetic-secret-value" } }); return true; });
		const connection = new CdpConnection(wire.endpoint); cleanup.push(() => connection.close());
		const rejection = connection.command("failed").catch((error: Error) => error);
		expect(await rejection).toMatchObject({ code: "cdp_failed", message: "CDP command failed failed." });
		expect((await rejection as Error).message).not.toContain("synthetic-secret-value");
		wire.setHandler((command) => { wire.send({ id: command.id, error: { code: -32601, message: "synthetic-secret-value" } }); return true; });
		await expect(connection.command("Fetch.enable")).rejects.toMatchObject({ code: "cdp_unsupported", message: "CDP command Fetch.enable failed (code -32601)." });
	});
});

describe("session-owned managed identity", () => {
	it("keeps scoped command timeouts local while using the retained owner socket and mappings", async () => {
		const { wire, transport } = await managedFixture(); await transport.manage("root");
		const scoped = transport.withCommandTimeout(20);
		expect(scoped.signal).toBe(transport.signal);
		expect(scoped.managedTargets()).toEqual(transport.managedTargets());
		wire.setHandler(command => command.method === "slow");
		const ordinary = transport.command("root", "slow");
		await expect(scoped.command("root", "slow")).rejects.toMatchObject({ code: "cdp_timeout" });
		const command = wire.commands.find(command => command.method === "slow")!;
		wire.send({ id: command.id, sessionId: command.sessionId, result: { ordinary: true } });
		await expect(ordinary).resolves.toEqual({ ordinary: true });
		expect(await scoped.command("root", "fast")).toEqual({ echoed: {} });
		expect(wire.upgrades()).toBe(1);
	});

	it("registers exact selected roots and descendant guards before activity without touching unrelated tabs", async () => {
		const { wire, transport, registrations } = await managedFixture();
		await transport.manage("selected-raw-id");
		await transport.command("selected-raw-id", "Page.bringToFront");
		const rootMethods = wire.commands.filter((command) => command.sessionId === "session-selected-raw-id").map((command) => command.method);
		expect(rootMethods.indexOf("Fetch.enable")).toBeLessThan(rootMethods.indexOf("Page.bringToFront"));
		wire.send({ method: "Target.attachedToTarget", sessionId: "session-selected-raw-id", params: { sessionId: "popup-session", waitingForDebugger: true, targetInfo: { targetId: "popup-raw", type: "page", openerId: "selected-raw-id", url: "https://popup.example/" } } });
		await waitFor(() => wire.commands.some((command) => command.sessionId === "popup-session" && command.method === "Runtime.runIfWaitingForDebugger"));
		expect(registrations).toEqual(["selected-raw-id", "popup-raw"]);
		const popupMethods = wire.commands.filter((command) => command.sessionId === "popup-session").map((command) => command.method);
		expect(popupMethods.indexOf("Fetch.enable")).toBeLessThan(popupMethods.indexOf("Runtime.runIfWaitingForDebugger"));
		expect(transport.managedTargets().find((target) => target.targetId === "popup-raw")).toMatchObject({ rootTargetId: "selected-raw-id", parentTargetId: "selected-raw-id", openerId: "selected-raw-id" });
		await expect(transport.command("unrelated-tab", "Page.bringToFront")).rejects.toMatchObject({ code: "target_missing" });
		expect(wire.commands.filter((command) => command.method === "Target.autoAttachRelated").map((command) => command.params.targetId)).toEqual(["selected-raw-id"]);
		expect(wire.commands.some((command) => command.method === "Target.setAutoAttach" && !command.sessionId)).toBe(false);
	});

	it("waits for the exact root attachment even when CDP emits it after the command response", async () => {
		const { wire, transport, registrations } = await managedFixture();
		wire.setHandler((command) => {
			if (command.method !== "Target.autoAttachRelated") return false;
			wire.send({ id: command.id, result: {} });
			setTimeout(() => wire.send({ method: "Target.attachedToTarget", params: { sessionId: "late-root-session", waitingForDebugger: false, targetInfo: { targetId: command.params.targetId, type: "page", url: "https://task.example/" } } }), 10);
			return true;
		});
		await expect(transport.manage("late-root")).resolves.toMatchObject({ targetId: "late-root" });
		expect(registrations).toEqual(["late-root"]);
	});

	it("rejects a failed auto-attach command without an unhandled rejection", async () => {
		const { wire, transport } = await managedFixture();
		wire.setHandler((command) => { if (command.method !== "Target.autoAttachRelated") return false; wire.send({ id: command.id, error: { message: "synthetic attach failure" } }); return true; });
		const unhandled: unknown[] = [];
		const listener = (reason: unknown) => unhandled.push(reason);
		process.on("unhandledRejection", listener);
		try {
			await expect(transport.manage("failed-root")).rejects.toMatchObject({ code: "cdp_failed" });
			await new Promise((resolve) => setImmediate(resolve));
			expect(unhandled).toEqual([]);
		} finally { process.off("unhandledRejection", listener); }
	});

	it("rejects an attachment waiter when disposed without an unhandled rejection", async () => {
		const { wire, transport } = await managedFixture(); wire.setHandler((command) => command.method === "Target.autoAttachRelated");
		const unhandled: unknown[] = [], listener = (reason: unknown) => unhandled.push(reason);
		process.on("unhandledRejection", listener);
		try {
			const managing = transport.manage("disposed-root");
			const rejected = expect(managing).rejects.toMatchObject({ code: "cdp_disconnected" });
			await waitFor(() => wire.commands.some((command) => command.method === "Target.autoAttachRelated"));
			transport.dispose(); await rejected; await new Promise((resolve) => setImmediate(resolve));
			expect(unhandled).toEqual([]);
		} finally { process.off("unhandledRejection", listener); }
	});

	it("times out when auto-attach succeeds without attaching the exact target", async () => {
		vi.useFakeTimers();
		try {
			const { wire, transport } = await managedFixture(); wire.setHandler((command) => { if (command.method !== "Target.autoAttachRelated") return false; wire.send({ id: command.id, result: {} }); return true; });
			const managing = transport.manage("missing-root");
			await vi.waitFor(() => expect(wire.commands.some((command) => command.method === "Target.autoAttachRelated")).toBe(true));
			const rejected = expect(managing).rejects.toMatchObject({ code: "cdp_timeout" });
			await vi.advanceTimersByTimeAsync(5000); await rejected;
		} finally { vi.useRealTimers(); }
	});

	it("rejects a root destroyed before its attachment", async () => {
		const { wire, transport } = await managedFixture(); wire.setHandler((command) => { if (command.method !== "Target.autoAttachRelated") return false; wire.send({ id: command.id, result: {} }); return true; });
		const managing = transport.manage("destroyed-root");
		await waitFor(() => wire.commands.some((command) => command.method === "Target.autoAttachRelated"));
		wire.send({ method: "Target.targetDestroyed", params: { targetId: "destroyed-root" } });
		await expect(managing).rejects.toMatchObject({ code: "target_missing" });
	});

	it("settles a caller cancellation and lets a retry complete the shared attachment", async () => {
		const { wire, transport } = await managedFixture(); let attempts = 0;
		wire.setHandler((command) => {
			if (command.method !== "Target.autoAttachRelated") return false;
			attempts++;
			wire.send({ id: command.id, result: {} });
			return true;
		});
		const caller = new AbortController(), first = transport.manage("retry-root", caller.signal);
		const rejected = expect(first).rejects.toMatchObject({ code: "cancelled" });
		await waitFor(() => attempts === 1); caller.abort(); await rejected;
		const retry = transport.manage("retry-root");
		wire.send({ method: "Target.attachedToTarget", params: { sessionId: "retry-session", waitingForDebugger: false, targetInfo: { targetId: "retry-root", type: "page", url: "https://task.example/" } } });
		await expect(retry).resolves.toMatchObject({ targetId: "retry-root", sessionId: "retry-session" });
		expect(attempts).toBe(1);
	});

	it("accepts a delayed reattachment after detaching the same target ID", async () => {
		const { wire, transport } = await managedFixture(); await transport.manage("same-root");
		wire.send({ method: "Target.detachedFromTarget", params: { sessionId: "session-same-root", targetId: "same-root" } });
		await waitFor(() => transport.managedTargets().length === 0);
		wire.setHandler((command) => {
			if (command.method !== "Target.autoAttachRelated") return false;
			wire.send({ id: command.id, result: {} });
			setTimeout(() => wire.send({ method: "Target.attachedToTarget", params: { sessionId: "reattached-session", waitingForDebugger: false, targetInfo: { targetId: command.params.targetId, type: "page", url: "https://task.example/" } } }), 10);
			return true;
		});
		await expect(transport.manage("same-root")).resolves.toMatchObject({ targetId: "same-root", sessionId: "reattached-session" });
	});

	it("coalesces simultaneous management of the same exact target", async () => {
		const { wire, transport, registrations } = await managedFixture();
		const selected = await Promise.all([transport.manage("root"), transport.manage("root")]);
		expect(selected.map((target) => target.targetId)).toEqual(["root", "root"]);
		expect(registrations).toEqual(["root"]);
		expect(wire.commands.filter((command) => command.method === "Target.autoAttachRelated")).toHaveLength(1);
	});

	it("cancels a caller waiting for guards and cancels registration on session disposal", async () => {
		let entered = false;
		const { transport } = await managedFixture(async () => { entered = true; await new Promise<void>(() => {}); });
		const caller = new AbortController();
		const operation = transport.manage("root", caller.signal);
		const rejected = expect(operation).rejects.toMatchObject({ code: "cancelled" });
		await waitFor(() => entered); caller.abort(); await rejected;
		const waiting = transport.command("root", "Page.bringToFront");
		const stopped = expect(waiting).rejects.toMatchObject({ code: "cancelled" });
		transport.dispose(); await stopped;
	});

	it("creates blank before registration rather than navigating unguarded", async () => {
		const { wire, transport } = await managedFixture();
		expect((await transport.create()).targetId).toBe("new-blank");
		expect(wire.commands[0]).toMatchObject({ method: "Target.createTarget", params: { url: "about:blank" } });
		expect(wire.commands.some((command) => command.method === "Page.navigate")).toBe(false);
	});

	it("maps exact same-process frames and clears contexts on navigation/removal", async () => {
		const { wire, transport } = await managedFixture(); await transport.manage("root");
		expect(await transport.frame("root", "login-frame")).toMatchObject({ frameId: "login-frame", targetId: "root", securityOrigin: "https://login.example", sessionId: "session-root" });
		await expect(transport.frame("root", "unknown-frame")).rejects.toMatchObject({ code: "frame_missing" });
		wire.send({ method: "Runtime.executionContextCreated", sessionId: "session-root", params: { context: { id: 7, origin: "https://login.example", auxData: { frameId: "login-frame", isDefault: true } } } });
		await vi.waitFor(async () => expect((await transport.frame("root", "login-frame")).executionContextId).toBe(7));
		const lease = await transport.frame("root", "login-frame");
		wire.send({ method: "Page.frameNavigated", sessionId: "session-root", params: { frame: { id: "login-frame", parentId: "frame-session-root", url: "https://sso.example/", securityOrigin: "https://sso.example", loaderId: "new-loader" } } });
		await vi.waitFor(async () => {
			const frame = await transport.frame("root", "login-frame");
			expect(frame).toMatchObject({ securityOrigin: "https://sso.example", loaderId: "new-loader" });
			expect(frame.executionContextId).toBeUndefined();
		});
		await expect(transport.revalidateFrame(lease)).rejects.toMatchObject({ code: "frame_stale" });
		wire.send({ method: "Page.frameDetached", sessionId: "session-root", params: { frameId: "login-frame", reason: "remove" } });
		await vi.waitFor(async () => expect(transport.frame("root", "login-frame")).rejects.toMatchObject({ code: "frame_missing" }));
	});

	it("queues an early paused request until exact attached-frame identity is ready without command deadlock", async () => {
		const { wire, transport } = await managedFixture();
		let treeCommand: WireCommand | undefined;
		wire.setHandler((command) => {
			if (command.method === "Fetch.enable") {
				wire.send({ method: "Page.frameAttached", sessionId: command.sessionId, params: { frameId: "early-child", parentFrameId: "frame-session-root" } });
				wire.send({ method: "Fetch.requestPaused", sessionId: command.sessionId, params: { requestId: "early-request", frameId: "early-child" } });
			}
			if (command.method === "Page.getFrameTree") { treeCommand = command; return true; }
		});
		const handled: string[] = [];
		transport.onEvent(async (event) => {
			if (event.method !== "Fetch.requestPaused") return;
			const frame = await transport.frame(event.targetId!, String(event.params.frameId));
			expect(frame).toMatchObject({ targetId: "root", sessionId: "session-root", frameId: "early-child", parentFrameId: "frame-session-root", url: "about:blank", securityOrigin: "null" });
			expect(frame.executionContextId).toBeUndefined();
			await transport.revalidateFrame(frame);
			await transport.command(event.targetId!, "Fetch.continueRequest", { requestId: event.params.requestId });
			handled.push(frame.frameId);
		});
		const managing = transport.manage("root");
		await waitFor(() => treeCommand !== undefined);
		expect(handled).toEqual([]);
		expect(wire.commands.some((command) => command.method === "Fetch.continueRequest")).toBe(false);
		wire.send({ id: treeCommand!.id, sessionId: "session-root", result: { frameTree: { frame: { id: "frame-session-root", url: "https://task.example/", securityOrigin: "https://task.example", loaderId: "root-loader" } } } });
		await managing;
		await waitFor(() => handled.length === 1);
		expect(wire.commands.find((command) => command.method === "Fetch.continueRequest")).toMatchObject({ sessionId: "session-root", params: { requestId: "early-request" } });
		const blank = await transport.frame("root", "early-child");
		wire.send({ method: "Page.frameNavigated", sessionId: "session-root", params: { frame: { id: "early-child", parentId: "frame-session-root", url: "https://login.example/", securityOrigin: "https://login.example", loaderId: "child-loader" } } });
		await vi.waitFor(async () => expect(transport.revalidateFrame(blank)).rejects.toMatchObject({ code: "frame_stale" }));
		await expect(transport.frame("root", "unobserved-child")).rejects.toMatchObject({ code: "frame_missing" });
	});

	it("invalidates opaque attached-frame leases on reparenting and detach", async () => {
		const { wire, transport } = await managedFixture(); await transport.manage("root");
		wire.send({ method: "Page.frameAttached", sessionId: "session-root", params: { frameId: "blank-child", parentFrameId: "frame-session-root" } });
		await vi.waitFor(async () => expect(await transport.frame("root", "blank-child")).toMatchObject({ securityOrigin: "null" }));
		const lease = await transport.frame("root", "blank-child");
		wire.send({ method: "Page.frameDetached", sessionId: "session-root", params: { frameId: "blank-child" } });
		wire.send({ method: "Page.frameAttached", sessionId: "session-root", params: { frameId: "blank-child", parentFrameId: "login-frame" } });
		await vi.waitFor(async () => expect(transport.revalidateFrame(lease)).rejects.toMatchObject({ code: "frame_stale" }));
		const reparented = await transport.frame("root", "blank-child");
		wire.send({ method: "Page.frameDetached", sessionId: "session-root", params: { frameId: "blank-child" } });
		await vi.waitFor(async () => expect(transport.revalidateFrame(reparented)).rejects.toMatchObject({ code: "frame_missing" }));
	});

	it("maps OOPIF owner sessions and independently projects request events", async () => {
		const { wire, transport, processes } = await managedFixture(); await transport.manage("root");
		wire.send({ method: "Target.attachedToTarget", params: { sessionId: "oop-session", waitingForDebugger: true, targetInfo: { targetId: "oop-target", type: "iframe", parentId: "root", url: "https://login.example/" } } });
		await waitFor(() => wire.commands.some((command) => command.sessionId === "oop-session" && command.method === "Runtime.runIfWaitingForDebugger"));
		wire.send({ method: "Runtime.executionContextCreated", sessionId: "oop-session", params: { context: { id: 99, auxData: { frameId: "login-frame", isDefault: true } } } });
		await vi.waitFor(async () => expect(await transport.frame("root", "login-frame")).toMatchObject({ targetId: "oop-target", sessionId: "oop-session", executionContextId: 99 }));
		vi.mocked(processes.inspect).mockClear();
		expect(await transport.resolvedFrames("root", 2)).toMatchObject([
			{ frameId: "frame-session-root", targetId: "root" },
			{ frameId: "login-frame", targetId: "oop-target", sessionId: "oop-session", executionContextId: 99 },
		]);
		expect(processes.inspect).toHaveBeenCalledOnce();
		const events: CdpEvent[] = []; transport.onEvent((event) => { events.push(event); });
		wire.send({ method: "Fetch.requestPaused", sessionId: "oop-session", params: { requestId: "iframe-request", frameId: "login-frame" } });
		wire.send({ method: "Network.requestWillBeSent", sessionId: "unrelated-session", params: { requestId: "ignore" } });
		await waitFor(() => events.length === 1);
		expect(events[0]).toMatchObject({ targetId: "oop-target", sessionId: "oop-session", params: { frameId: "login-frame" } });
	});

	it("normalizes Windows CIM ISO and persisted JSON-date process creation times to milliseconds", () => {
		expect(windowsCreationTime("2026-10-23T16:24:20.117409-04:00")).toBe(1792787060117);
		expect(windowsCreationTime("/Date(1792787060117)/")).toBe(1792787060117);
		expect(windowsCreationTime("not-a-date")).toBeUndefined();
		const saved = state(9222);
		const observed = { ...processInfo(saved), creationTime: "2026-10-23T16:24:20.117409-04:00" };
		expect(processMatches({ ...saved, processStartTime: "/Date(1792787060117)/" }, observed)).toBe(true);
	});

	it.each(["pid", "creationTime", "executablePath", "userDataDir", "profileDirectory", "port", "remoteDebuggingAddress"] as const)("rejects stale process %s before a page command", async (field) => {
		const { wire, transport, saved, replaceProcess, processes } = await managedFixture(); await transport.manage("root");
		const original = processInfo(saved);
		const changed = { ...original, [field]: typeof original[field] === "number" ? 999 : "changed" };
		expect(processMatches(saved, changed)).toBe(false);
		replaceProcess(changed);
		await expect(transport.command("root", "Page.navigate", { url: "https://task.example/" })).rejects.toMatchObject({ code: "session_stale" });
		expect(wire.commands.some((command) => command.method === "Page.navigate")).toBe(false);
		expect(transport.signal.aborted).toBe(true); expect(processes.terminate).not.toHaveBeenCalled();
	});

	it("tracks replacement contexts without clearing a new context when the old one is destroyed", async () => {
		const { wire, transport } = await managedFixture(); await transport.manage("root");
		for (const id of [1, 2]) wire.send({ method: "Runtime.executionContextCreated", sessionId: "session-root", params: { context: { id, auxData: { frameId: "login-frame", isDefault: true } } } });
		wire.send({ method: "Runtime.executionContextDestroyed", sessionId: "session-root", params: { executionContextId: 1 } });
		await vi.waitFor(async () => expect((await transport.frame("root", "login-frame")).executionContextId).toBe(2));
		wire.send({ method: "Runtime.executionContextsCleared", sessionId: "session-root", params: {} });
		await vi.waitFor(async () => expect((await transport.frame("root", "login-frame")).executionContextId).toBeUndefined());
	});

	it.each(["startup", "ready"])("binds browser-level workers to their exact parent frame during %s", async timing => {
		const { wire, transport, registrations } = await managedFixture();
		const worker = { method: "Target.attachedToTarget", params: { sessionId: "worker-session", waitingForDebugger: true, targetInfo: { targetId: "worker", type: "worker", parentFrameId: "frame-session-root" } } };
		if (timing === "startup") wire.setHandler(command => {
			if (command.method !== "Target.autoAttachRelated") return false;
			wire.send({ method: "Target.attachedToTarget", params: { sessionId: "session-root", waitingForDebugger: false, targetInfo: { targetId: "root", type: "page", url: "https://task.example/" } } });
			wire.send(worker);
			wire.send({ id: command.id, result: {} });
			return true;
		});
		await transport.manage("root");
		if (timing === "ready") wire.send(worker);
		await waitFor(() => wire.commands.some(command => command.sessionId === "worker-session" && command.method === "Runtime.runIfWaitingForDebugger"));
		expect(registrations).toEqual(["root", "worker"]);
		expect(transport.managedTargets().find(target => target.targetId === "worker")).toMatchObject({ rootTargetId: "root", parentTargetId: "root" });
		const methods = wire.commands.filter(command => command.sessionId === "worker-session").map(command => command.method);
		expect(methods.indexOf("Fetch.enable")).toBeLessThan(methods.indexOf("Runtime.runIfWaitingForDebugger"));
	});

	it("keeps the selected tab connected when navigation starts a browser-level service worker", async () => {
		const { wire, transport, registrations } = await managedFixture();
		await transport.manage("root");
		wire.setHandler(command => {
			if (command.method !== "Page.navigate") return false;
			const filter = wire.commands.find(candidate => candidate.method === "Target.autoAttachRelated")?.params.filter;
			const match = Array.isArray(filter) ? filter.find(entry => !entry.type || entry.type === "service_worker") : undefined;
			if (!match?.exclude) wire.send({ method: "Target.attachedToTarget", params: { sessionId: "service-worker-session", targetInfo: { targetId: "service-worker", type: "service_worker" }, waitingForDebugger: false } });
			return false;
		});
		await expect(transport.command("root", "Page.navigate", { url: "https://task.example/" })).resolves.toBeDefined();
		await expect(transport.command("root", "Page.bringToFront")).resolves.toBeDefined();
		expect(registrations).toEqual(["root"]);
	});

	it.each(["service_worker", "shared_worker", "worker"])("keeps native page control connected when a %s starts", async (type) => {
		const wire = await fixture(), saved = state(wire.port), info = processInfo(saved);
		const runtime = new BrowserRuntime({ inspect: async () => info, list: async () => [info], terminate: async () => {} }, () => saved, 0);
		const page = new browserControl.BrowserPageProtocol({ runtime });
		cleanup.push(() => page.dispose());
		wire.setHandler(command => {
			if (command.method !== "Page.navigate") return false;
			for (const attachment of wire.commands.filter(item => item.method === "Target.autoAttachRelated" || item.method === "Target.setAutoAttach")) {
				const filter = attachment.params.filter;
				// CDP's first matching rule wins. Simulate a worker arriving before the navigation reply.
				const rule = Array.isArray(filter) ? filter.find(entry => entry.type === undefined || entry.type === type) : {};
				if (rule && !rule.exclude) {
					const targetInfo = { targetId: "background", type, ...(type === "worker" ? { parentId: "new-blank" } : {}) };
					wire.send({ method: "Target.attachedToTarget", sessionId: attachment.sessionId, params: { sessionId: "background-session", waitingForDebugger: true, targetInfo } });
					if (type === "worker") wire.send({ method: "Target.detachedFromTarget", sessionId: attachment.sessionId, params: { sessionId: "background-session" } });
					break;
				}
			}
			return false;
		});
		const tab = await page.open(saved, "https://task.example/next");
		await page.select(saved, tab.id);
		expect(wire.commands.some(command => command.sessionId === "background-session")).toBe(false);
		expect(wire.upgrades()).toBe(1);
	});

	it("refuses browser-level workers whose parent frame is outside managed targets", async () => {
		const { wire, transport, registrations } = await managedFixture(); await transport.manage("root");
		wire.send({ method: "Target.attachedToTarget", params: { sessionId: "unrelated-worker-session", waitingForDebugger: true, targetInfo: { targetId: "unrelated-worker", type: "worker", parentFrameId: "unrelated-frame" } } });
		await waitFor(() => transport.signal.aborted);
		expect(registrations).toEqual(["root"]);
		expect(wire.commands.some(command => command.sessionId === "unrelated-worker-session")).toBe(false);
	});

	it("registers nested worker descendants before resuming their execution", async () => {
		const { wire, transport, registrations } = await managedFixture(); await transport.manage("root");
		wire.send({ method: "Target.attachedToTarget", sessionId: "session-root", params: { sessionId: "worker-session", waitingForDebugger: true, targetInfo: { targetId: "worker", type: "worker" } } });
		await waitFor(() => wire.commands.some((command) => command.sessionId === "worker-session" && command.method === "Runtime.runIfWaitingForDebugger"));
		wire.send({ method: "Target.attachedToTarget", sessionId: "worker-session", params: { sessionId: "nested-session", waitingForDebugger: true, targetInfo: { targetId: "nested", type: "worker" } } });
		await waitFor(() => wire.commands.some((command) => command.sessionId === "nested-session" && command.method === "Runtime.runIfWaitingForDebugger"));
		expect(registrations).toEqual(["root", "worker", "nested"]);
		expect(transport.managedTargets().find((target) => target.targetId === "nested")).toMatchObject({ rootTargetId: "root", parentTargetId: "worker" });
		expect(wire.commands.some((command) => command.sessionId === "nested-session" && command.method === "Page.enable")).toBe(false);
	});

	it("rejects replaced/absent saved sessions even with an unchanged process", async () => {
		const { transport, saved, replaceState } = await managedFixture(); await transport.manage("root");
		replaceState({ ...saved, sessionId: "reloaded-session" });
		await expect(transport.frame("root", "login-frame")).rejects.toMatchObject({ code: "session_stale" });
		expect(transport.managedTargets()).toEqual([]);
	});

	it("rejects a detached exact target, never substituting a same-URL tab", async () => {
		const { wire, transport } = await managedFixture(); await transport.manage("root");
		wire.send({ method: "Target.detachedFromTarget", params: { sessionId: "session-root", targetId: "root" } });
		await waitFor(() => transport.managedTargets().length === 0);
		await expect(transport.command("root", "Page.bringToFront")).rejects.toMatchObject({ code: "target_missing" });
	});

	it("disconnects on failed guard registration without resuming a paused descendant", async () => {
		const { wire, transport } = await managedFixture(async ({ target, command }) => {
			if (target.parentTargetId) throw new Error("synthetic guard failure");
			await command("Fetch.enable");
		});
		await transport.manage("root");
		wire.send({ method: "Target.attachedToTarget", sessionId: "session-root", params: { sessionId: "child", waitingForDebugger: true, targetInfo: { targetId: "child-target", type: "page", openerId: "root" } } });
		await waitFor(() => transport.signal.aborted);
		expect(wire.commands.some((command) => command.sessionId === "child" && command.method === "Runtime.runIfWaitingForDebugger")).toBe(false);
	});

	it("lifetime cancellation closes the socket and invalidates managed mappings", async () => {
		const session = new AbortController();
		const { wire, transport, processes } = await managedFixture(undefined, session.signal); await transport.manage("root");
		wire.setHandler((command) => command.method === "pending");
		const operation = transport.command("root", "pending");
		const rejected = expect(operation).rejects.toMatchObject({ code: "cdp_disconnected" });
		await waitFor(() => wire.commands.some((command) => command.method === "pending"));
		session.abort(); await rejected;
		expect(transport.signal.aborted).toBe(true); expect(transport.managedTargets()).toEqual([]);
		expect(processes.terminate).not.toHaveBeenCalled();
	});

	it("explicit attached stop clears only the session record after transport shutdown", async () => {
		const { wire, transport, runtime, saved, processes } = await managedFixture(); await transport.manage("operator-tab");
		vi.spyOn(browserControl, "loadBrowserState").mockReturnValue(saved);
		const rm = vi.spyOn(fs.promises, "rm").mockResolvedValue(undefined);
		expect(await runtime.stop()).toMatchObject({ code: 0, stdout: "close-attached: preserved" });
		expect(rm).toHaveBeenCalledWith(browserControl.getBrowserStatePath(), { force: true });
		expect(transport.signal.aborted).toBe(true); expect(processes.terminate).not.toHaveBeenCalled();
		expect(wire.commands.some((command) => ["Browser.close", "Target.closeTarget"].includes(command.method))).toBe(false);
	});

	it("only terminates an exact owned process, then uses the native liveness check before clearing the record", async () => {
		const saved: BrowserSessionState = { ...state(9222), sessionMode: "owned", launchMarker: "marker" };
		const info = { ...processInfo(saved), marker: saved.launchMarker };
		const inspect = vi.fn(async () => info);
		const terminate = vi.fn(async () => {});
		const isRunning = vi.fn(() => false);
		vi.spyOn(browserControl, "loadBrowserState").mockReturnValue(saved);
		const rm = vi.spyOn(fs.promises, "rm").mockResolvedValue(undefined);
		const runtime = new BrowserRuntime({ inspect, terminate, isRunning, list: async () => [] });
		await expect(runtime.stop()).resolves.toMatchObject({ code: 0, stdout: "close-owned: stopped" });
		expect(inspect).toHaveBeenCalledOnce();
		expect(terminate).toHaveBeenCalledWith(saved.pid);
		expect(isRunning).toHaveBeenCalledWith(saved.pid);
		expect(rm).toHaveBeenCalledOnce();

		terminate.mockClear(); isRunning.mockClear();
		inspect.mockResolvedValue({ ...info, creationTime: "different" });
		await expect(runtime.stop()).resolves.toMatchObject({ code: 0, stdout: "close-owned: detached" });
		expect(terminate).not.toHaveBeenCalled();
		expect(isRunning).not.toHaveBeenCalled();
	});

	it("coalesces concurrent process inspections so slow Windows checks do not stale a page operation", async () => {
		const wire = await fixture(), saved = state(wire.port);
		let inspections = 0;
		const runtime = new BrowserRuntime({ inspect: async () => { inspections++; await new Promise((resolve) => setTimeout(resolve, 50)); return processInfo(saved); }, list: async () => [], terminate: async () => {} }, () => saved, 0);
		await Promise.all(Array.from({ length: 20 }, () => runtime.revalidateSession(saved)));
		expect(inspections).toBe(1);
		await runtime.revalidateSession(saved);
		expect(inspections).toBe(2);
	});

	it("reuses a verified process briefly, then re-inspects and detects a replaced process", async () => {
		const wire = await fixture(), saved = state(wire.port);
		let info: ProcessInfo = processInfo(saved), inspections = 0;
		let current = saved;
		const read = vi.fn(() => current);
		const runtime = new BrowserRuntime({ inspect: async () => { inspections++; return info; }, list: async () => [], terminate: async () => {} }, read, 2_000);
		const now = vi.spyOn(Date, "now");
		try {
			now.mockReturnValue(1_000);
			await runtime.revalidateSession(saved);
			read.mockClear();
			await runtime.revalidateSession(saved);
			expect(read).toHaveBeenCalledOnce();
			expect(inspections).toBe(1);
			info = { ...info, creationTime: "replaced" };
			now.mockReturnValue(3_001);
			await expect(runtime.revalidateSession(saved)).rejects.toMatchObject({ code: "session_stale" });
			expect(inspections).toBe(2);
			info = processInfo(saved);
			await runtime.revalidateSession(saved);
			current = { ...saved, sessionId: "replaced" };
			await expect(runtime.revalidateSession(saved)).rejects.toMatchObject({ code: "session_stale" });
			expect(inspections).toBe(3);
		} finally { now.mockRestore(); }
	});

	it("re-inspects the process for every new connection", async () => {
		const wire = await fixture(), saved = state(wire.port);
		let inspections = 0;
		const runtime = new BrowserRuntime({ inspect: async () => { inspections++; return processInfo(saved); }, list: async () => [], terminate: async () => {} }, () => saved, 60_000);
		await runtime.revalidateSession(saved);
		runtime.disposeTransport();
		await runtime.revalidateSession(saved);
		expect(inspections).toBe(2);
	});

	it("uses a connection-scoped inspector for current OS checks and releases it on socket loss", async () => {
		const wire = await fixture(), saved = state(wire.port);
		const openInspector = vi.fn(() => ({ inspect: vi.fn(async () => processInfo(saved)), dispose: vi.fn() }));
		const processes: ProcessAdapter = { openInspector, inspect: vi.fn(async () => undefined), list: async () => [], terminate: async () => {} };
		const runtime = new BrowserRuntime(processes, () => saved, 0);
		cleanup.push(() => runtime.disposeTransport());
		const options = { register: async () => {} };
		const first = await runtime.connectTransport(saved, options);
		await first.manage("root");
		const inspector = openInspector.mock.results[0]!.value!;
		expect(openInspector).toHaveBeenCalledOnce();
		expect(inspector.inspect.mock.calls.length).toBeGreaterThan(1);
		expect(processes.inspect).not.toHaveBeenCalled();
		wire.disconnect();
		await waitFor(() => inspector.dispose.mock.calls.length === 1);

		const second = await runtime.connectTransport(saved, options);
		await second.manage("root");
		const current = openInspector.mock.results[1]!.value!;
		current.inspect.mockResolvedValue({ ...processInfo(saved), creationTime: "different" });
		await expect(second.revalidate()).rejects.toMatchObject({ code: "session_stale" });
		expect(current.dispose).toHaveBeenCalledOnce();
	});

	it("shutdown while connecting cannot publish a stale transport", async () => {
		const wire = await fixture(), saved = state(wire.port);
		let release: (() => void) | undefined;
		const inspection = new Promise<void>((resolve) => { release = resolve; });
		let inspecting = false;
		const runtime = new BrowserRuntime({ inspect: async () => { inspecting = true; await inspection; return processInfo(saved); }, list: async () => [], terminate: async () => {} }, () => saved);
		const connecting = runtime.connectTransport(saved, { register: async () => {} });
		const rejected = expect(connecting).rejects.toMatchObject({ code: "cancelled" });
		await waitFor(() => inspecting); runtime.disposeTransport(); release!(); await rejected;
		expect(wire.commands).toEqual([]);
	});

	it("shutdown/reload is idempotent and never closes tabs or terminates attached browsers", async () => {
		const { wire, runtime, transport, saved, processes } = await managedFixture(); await transport.manage("operator-tab");
		wire.setHandler((command) => command.method === "pending");
		const pending = transport.command("operator-tab", "pending");
		const rejected = expect(pending).rejects.toMatchObject({ code: "cdp_disconnected" });
		await waitFor(() => wire.commands.some((command) => command.method === "pending"));
		runtime.disposeTransport(); runtime.disposeTransport(); await rejected;
		const fresh = await runtime.connectTransport(saved, { register: async ({ command }) => { await command("Fetch.enable"); } });
		await fresh.manage("operator-tab");
		expect(wire.upgrades()).toBe(2);
		expect(processes.terminate).not.toHaveBeenCalled();
		expect(wire.commands.some((command) => ["Target.closeTarget", "Browser.close"].includes(command.method))).toBe(false);
		expect(transport.managedTargets()).toEqual([]);
	});
});
