import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { createInterface } from "node:readline";
import { randomUUID } from "node:crypto";
import {
	BrowserControlError,
	discoverBraveProfiles,
	getBrowserStatePath,
	listAllTargets,
	loadBrowserState,
	readBrowserConfig,
	resolveConfiguredProfile,
	saveBrowserState,
	type BrowserCommandResult,
	type BrowserSessionState,
	type ExtensionMode,
	type ProfileMode,
} from "./browser-control.js";
import { getAgentDir } from "./json-file.js";
import { BrowserCdpTransport, type BrowserCdpOptions } from "./browser-cdp-transport.js";

const execFileAsync = promisify(execFile);

export interface ProcessInfo {
	pid: number;
	parentPid: number;
	creationTime: string | number;
	executablePath: string;
	marker?: string;
	port?: string;
	remoteDebuggingAddress?: string;
	userDataDir?: string;
	profileDirectory?: string;
}

interface ProcessInspector {
	inspect(pid: number): Promise<ProcessInfo | undefined>;
	list?(): Promise<ProcessInfo[]>;
	dispose(): void;
}

export interface ProcessAdapter {
	inspect(pid: number): Promise<ProcessInfo | undefined>;
	openInspector?(): ProcessInspector;
	list(): Promise<ProcessInfo[]>;
	terminate(pid: number): Promise<void>;
	isRunning?(pid: number): boolean;
}

function fields(argv: string[]): Partial<ProcessInfo> {
	const result: Partial<ProcessInfo> = {};
	for (const argument of argv) {
		for (const [key, prefix] of [["marker", "--pi-launch-marker="], ["port", "--remote-debugging-port="], ["remoteDebuggingAddress", "--remote-debugging-address="], ["userDataDir", "--user-data-dir="], ["profileDirectory", "--profile-directory="]] as const) {
			if (argument.startsWith(prefix)) result[key] = argument.slice(prefix.length);
		}
	}
	return result;
}

export function browserLaunchArgs(input: { cdpPort: number; userDataDir: string; profileDirectory: string; marker: string; extensionMode: ExtensionMode; allowLocalhostTlsErrors?: boolean }): string[] {
	const args = ["--remote-debugging-address=127.0.0.1", `--remote-debugging-port=${input.cdpPort}`, `--user-data-dir=${path.resolve(input.userDataDir)}`, `--profile-directory=${input.profileDirectory}`, `--pi-launch-marker=${input.marker}`, "--no-first-run", "--no-default-browser-check"];
	if (input.allowLocalhostTlsErrors) args.push("--allow-insecure-localhost");
	if (input.extensionMode === "disabled") args.push("--disable-extensions", "--disable-component-extensions-with-background-pages");
	return args;
}

export function windowsArgv(commandLine: string): string[] {
	const output: string[] = [];
	let token = "", quoted = false, slashes = 0;
	for (const character of commandLine ?? "") {
		if (character === "\\") { slashes++; continue; }
		if (character === '"') {
			token += "\\".repeat(Math.floor(slashes / 2));
			if (slashes % 2) token += '"'; else quoted = !quoted;
			slashes = 0;
			continue;
		}
		token += "\\".repeat(slashes); slashes = 0;
		if (/\s/.test(character) && !quoted) { if (token) { output.push(token); token = ""; } } else token += character;
	}
	token += "\\".repeat(slashes);
	if (token) output.push(token);
	return output;
}

function canonical(value: string): string {
	const resolved = path.resolve(value).replace(/[\\/]+$/, "");
	return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

function windowsItems(value: unknown): ProcessInfo[] {
	const items = Array.isArray(value) ? value : value && typeof value === "object" ? [value] : [];
	return items.flatMap((raw) => {
		const item = raw as Record<string, unknown>;
		if (!item.ProcessId) return [];
		const argv = windowsArgv(String(item.CommandLine ?? ""));
		return [{ pid: Number(item.ProcessId), parentPid: Number(item.ParentProcessId ?? 0), creationTime: String(item.CreationDate ?? ""), executablePath: String(item.ExecutablePath ?? argv[0] ?? ""), ...fields(argv) }];
	});
}

const WINDOWS_PROCESS_FIELDS = "Select-Object ProcessId,ParentProcessId,CreationDate,ExecutablePath,CommandLine | ConvertTo-Json -Compress";
const WINDOWS_INSPECT_TIMEOUT_MS = 3_000;

// Keep Windows PowerShell warm for this session, not the process data. Stdin accepts
// a PID or a fixed list command; every reply is a fresh CIM query.
function openWindowsInspector(): ProcessInspector {
	const script = `
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
Import-Module CimCmdlets -ErrorAction Stop
while ($null -ne ($line = [Console]::ReadLine())) {
  $processId = 0
  try {
    if ($line -eq 'list') { $json = Get-CimInstance Win32_Process -ErrorAction Stop | ${WINDOWS_PROCESS_FIELDS} }
    elseif ([int]::TryParse($line, [ref]$processId) -and $processId -gt 0) { $json = Get-CimInstance Win32_Process -Filter "ProcessId = $processId" -ErrorAction Stop | ${WINDOWS_PROCESS_FIELDS} }
    else { break }
  } catch { $json = $null }
  if ($null -eq $json) { $json = 'null' }
  [Console]::WriteLine($json)
}
`;
	const child = spawn("powershell", ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")], { stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
	const replies = createInterface({ input: child.stdout, crlfDelay: Infinity });
	let closed = false;
	let pending: { pid?: number; resolve: (items: ProcessInfo[]) => void; timer: NodeJS.Timeout } | undefined;
	const finish = (items: ProcessInfo[] = []) => {
		if (!pending) return;
		const { resolve, timer } = pending;
		pending = undefined;
		clearTimeout(timer);
		resolve(items);
	};
	const dispose = () => {
		if (closed) return;
		closed = true;
		finish();
		replies.close();
		child.stdin.destroy();
		child.stdout.destroy();
		child.kill();
	};
	child.on("error", dispose);
	child.stdin.on("error", dispose);
	replies.on("error", dispose);
	replies.on("close", dispose);
	replies.on("line", (line) => {
		if (!pending) { dispose(); return; }
		try {
			const items = windowsItems(JSON.parse(line));
			if (pending.pid !== undefined && items.some(item => item.pid !== pending?.pid)) { dispose(); return; }
			finish(items);
		} catch { dispose(); }
	});
	const query = async (pid?: number) => {
		if (closed || pending) return [];
		return await new Promise<ProcessInfo[]>((resolve) => {
			pending = { pid, resolve, timer: setTimeout(dispose, pid === undefined ? 10_000 : WINDOWS_INSPECT_TIMEOUT_MS) };
			child.stdin.write(`${pid ?? "list"}\n`);
		});
	};
	return {
		inspect: async (pid) => Number.isSafeInteger(pid) && pid > 0 ? (await query(pid))[0] : undefined,
		list: () => query(),
		dispose,
	};
}

export function createProcessAdapter(platform = process.platform): ProcessAdapter {
	if (platform === "win32") {
		const query = async (filter?: number) => {
			const command = `Get-CimInstance Win32_Process${filter ? ` -Filter 'ProcessId = ${filter}'` : ""} | ${WINDOWS_PROCESS_FIELDS}`;
			try {
				const { stdout } = await execFileAsync("powershell", ["-NoProfile", "-Command", command], { timeout: filter ? WINDOWS_INSPECT_TIMEOUT_MS : 10_000, windowsHide: true });
				return windowsItems(stdout.trim() ? JSON.parse(stdout) : []);
			} catch { return []; }
		};
		return {
			inspect: async (pid) => (await query(pid))[0],
			openInspector: openWindowsInspector,
			list: () => query(),
			// Node uses TerminateProcess on Windows, the same forced stop as Stop-Process.
			terminate: async (pid) => { process.kill(pid, "SIGTERM"); },
			isRunning: (pid) => {
				try { return process.kill(pid, 0); }
				catch (error) { if ((error as NodeJS.ErrnoException).code === "ESRCH") return false; throw error; }
			},
		};
	}
	if (platform === "darwin") {
		const list = async () => {
			try {
				const { stdout } = await execFileAsync("ps", ["-axo", "pid=,ppid=,lstart=,command="], { timeout: 5000 });
				return stdout.split(/\r?\n/).flatMap((line): ProcessInfo[] => {
					const match = /^\s*(\d+)\s+(\d+)\s+(\S+\s+\S+\s+\d+\s+\S+\s+\d+)\s+(.+)$/.exec(line);
					if (!match) return [];
					const argv = windowsArgv(match[4]!);
					return [{ pid: Number(match[1]), parentPid: Number(match[2]), creationTime: match[3]!, executablePath: argv[0] ?? "", ...fields(argv) }];
				});
			} catch { return []; }
		};
		return { inspect: async (pid) => (await list()).find((item) => item.pid === pid), list, terminate: async (pid) => { process.kill(pid, "SIGTERM"); } };
	}
	const inspect = async (pid: number): Promise<ProcessInfo | undefined> => {
		try {
			let argv = (await fs.promises.readFile(`/proc/${pid}/cmdline`)).toString().split("\0").filter(Boolean);
			// Chromium rewrites its process title into one space-joined cmdline entry; split it back into arguments.
			if (argv.length === 1 && /\s--/.test(argv[0]!)) argv = windowsArgv(argv[0]!);
			const tail = (await fs.promises.readFile(`/proc/${pid}/stat`, "ascii")).split(") ")[1]!.split(" ");
			return { pid, parentPid: Number(tail[1]), creationTime: Number(tail[19]) / 100, executablePath: await linuxExecutablePath(pid, argv[0] ?? ""), ...fields(argv) };
		} catch { return undefined; }
	};
	return {
		inspect,
		list: async () => (await fs.promises.readdir("/proc")).filter((name) => /^\d+$/.test(name)).slice(0, 4096).reduce(async (pending, value) => { const result = await pending; const item = await inspect(Number(value)); if (item) result.push(item); return result; }, Promise.resolve([] as ProcessInfo[])),
		terminate: async (pid) => { process.kill(pid, "SIGTERM"); },
	};
}

function sameSessionTuple(expected: BrowserSessionState, current: BrowserSessionState | undefined): boolean {
	return Boolean(current && current.sessionId === expected.sessionId
		&& current.sessionMode === expected.sessionMode && current.pid === expected.pid
		&& current.processStartTime === expected.processStartTime
		&& current.executablePath === expected.executablePath && current.userDataDir === expected.userDataDir
		&& current.profileDirectory === expected.profileDirectory && current.cdpPort === expected.cdpPort
		&& current.launchMarker === expected.launchMarker);
}

function processKey(state: BrowserSessionState): string {
	return JSON.stringify([state.sessionId, state.pid, state.processStartTime, state.executablePath, state.userDataDir, state.profileDirectory, state.cdpPort, state.sessionMode, state.launchMarker]);
}

export function windowsCreationTime(value: string | number): number | undefined {
	if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
	const serialized = /^\/Date\((-?\d+)(?:[+-]\d+)?\)\/$/.exec(value);
	if (serialized) return Number(serialized[1]);
	if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/.test(value)) return undefined;
	const parsed = Date.parse(value);
	return Number.isFinite(parsed) ? parsed : undefined;
}

export function processMatches(state: BrowserSessionState, info: ProcessInfo | undefined): boolean {
	if (!info) return false;
	const observedCreationTime = windowsCreationTime(info.creationTime);
	const savedCreationTime = windowsCreationTime(state.processStartTime);
	const creationTimeMatches = observedCreationTime !== undefined && savedCreationTime !== undefined
		? observedCreationTime === savedCreationTime
		: info.creationTime === state.processStartTime;
	const identityMatches = info.pid === state.pid && creationTimeMatches
		&& canonical(info.executablePath) === canonical(state.executablePath)
		&& canonical(info.userDataDir ?? "") === canonical(state.userDataDir)
		&& info.profileDirectory === state.profileDirectory
		&& Number(info.port) === state.cdpPort;
	if (!identityMatches) return false;
	if (state.sessionMode === "attached") return info.remoteDebuggingAddress === "127.0.0.1";
	return typeof state.launchMarker === "string" && info.marker === state.launchMarker;
}

async function freePort(): Promise<number> {
	return await new Promise((resolve, reject) => {
		const server = net.createServer();
		server.once("error", reject);
		server.listen(0, "127.0.0.1", () => { const address = server.address(); const port = typeof address === "object" && address ? address.port : 0; server.close((error) => error ? reject(error) : resolve(port)); });
	});
}

function findBrave(): string | undefined {
	const candidates = [process.env.BRAVE_PATH,
		...(process.platform === "win32" ? [process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "BraveSoftware/Brave-Browser/Application/brave.exe"), process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, "BraveSoftware/Brave-Browser/Application/brave.exe"), process.env["PROGRAMFILES(X86)"] && path.join(process.env["PROGRAMFILES(X86)"]!, "BraveSoftware/Brave-Browser/Application/brave.exe")] : process.platform === "darwin" ? ["/Applications/Brave Browser.app/Contents/MacOS/Brave Browser"] : ["/usr/bin/brave-browser", "/usr/bin/brave"]),
	].filter((value): value is string => Boolean(value));
	const found = candidates.find((candidate) => fs.existsSync(candidate));
	return found && process.platform === "linux" ? resolveLinuxBraveBinary(found) : found;
}

/** Debian/Ubuntu Brave launchers (/usr/bin/brave-browser) are symlinks to a shell wrapper
 * that starts /opt/brave.com/brave/brave as a child. Ownership checks compare the running
 * binary, so resolve a wrapper to the sibling binary and launch that binary directly. */
export function resolveLinuxBraveBinary(candidate: string): string {
	try {
		const real = fs.realpathSync(candidate);
		const head = Buffer.alloc(2);
		const fd = fs.openSync(real, "r");
		try { fs.readSync(fd, head, 0, 2, 0); } finally { fs.closeSync(fd); }
		if (head.toString() !== "#!") return real;
		const sibling = path.join(path.dirname(real), "brave");
		return fs.existsSync(sibling) ? fs.realpathSync(sibling) : real;
	} catch { return candidate; }
}

async function linuxExecutablePath(pid: number, argv0: string): Promise<string> {
	try { return await fs.promises.readlink(`/proc/${pid}/exe`); }
	catch { return argv0; }
}

/** Linux display for launched Brave: the current DISPLAY, else the Xvfb display named by
 * BROWSER_DISPLAY (default :99) on headless hosts. Undefined elsewhere. */
export function linuxDisplay(env: NodeJS.ProcessEnv = process.env, platform = process.platform): string | undefined {
	if (platform !== "linux" || env.DISPLAY) return undefined;
	return env.BROWSER_DISPLAY || ":99";
}

export const DEFAULT_CDP_PORT = 9222;
const CDP_STARTUP_TIMEOUT_MS = 15_000;
const CDP_POLL_INTERVAL_MS = 250;

function validateCdpPort(port: number): number {
	if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new BrowserControlError("invalid_port", "CDP port must be an integer from 1 through 65535.");
	return port;
}

export interface CdpProbeResult {
	status: "ready" | "unreachable" | "http_error" | "invalid_json" | "invalid_endpoint";
	httpStatus?: number;
	product?: string;
	protocolVersion?: string;
}

export function inspectCdpVersion(value: unknown): Pick<CdpProbeResult, "status" | "product" | "protocolVersion"> {
	if (!value || typeof value !== "object" || Array.isArray(value)) return { status: "invalid_endpoint" };
	const record = value as Record<string, unknown>;
	const product = typeof record.Browser === "string" ? record.Browser.slice(0, 120) : undefined;
	const protocolVersion = typeof record["Protocol-Version"] === "string" ? record["Protocol-Version"].slice(0, 40) : undefined;
	return typeof record.webSocketDebuggerUrl === "string" && record.webSocketDebuggerUrl.startsWith("ws://127.0.0.1:")
		? { status: "ready", ...(product ? { product } : {}), ...(protocolVersion ? { protocolVersion } : {}) }
		: { status: "invalid_endpoint", ...(product ? { product } : {}), ...(protocolVersion ? { protocolVersion } : {}) };
}

async function probeCdp(port: number, timeoutMs = 2_000): Promise<CdpProbeResult> {
	try {
		const response = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(timeoutMs) });
		if (!response.ok) return { status: "http_error", httpStatus: response.status };
		try { return inspectCdpVersion(await response.json()); }
		catch { return { status: "invalid_json" }; }
	} catch { return { status: "unreachable" }; }
}

async function cdpOnline(port: number): Promise<boolean> {
	return (await probeCdp(port)).status === "ready";
}

async function waitForCdp(port: number, onProbe: (probe: CdpProbeResult) => void, signal?: AbortSignal, errorCode: "launch_failed" | "attach_failed" = "launch_failed", timeoutMs = CDP_STARTUP_TIMEOUT_MS): Promise<void> {
	const startedAt = Date.now();
	while (Date.now() - startedAt < timeoutMs) {
		if (signal?.aborted) throw new BrowserControlError("cancelled", "Browser operation was cancelled.");
		const remainingMs = timeoutMs - (Date.now() - startedAt);
		const probe = await probeCdp(port, Math.min(2_000, Math.max(1, remainingMs)));
		onProbe(probe);
		if (probe.status === "ready") return;
		const elapsedMs = Date.now() - startedAt;
		if (elapsedMs >= timeoutMs) break;
		await new Promise((resolve) => setTimeout(resolve, Math.min(CDP_POLL_INTERVAL_MS, timeoutMs - elapsedMs)));
	}
	throw new BrowserControlError(errorCode, `Brave CDP endpoint did not become available within ${timeoutMs / 1000} seconds.`);
}

const PROCESS_VERIFICATION_REUSE_MS = 2_000;

export class BrowserRuntime {
	private readonly processes: ProcessAdapter;
	private transport?: BrowserCdpTransport;
	private inspector?: ProcessInspector;
	private launchedInspector?: { state: BrowserSessionState; inspector: ProcessInspector };
	private transportGeneration = 0;
	private readonly stateReader: () => BrowserSessionState | undefined;
	// Every CDP command revalidates. Concurrent callers share one in-flight OS inspection,
	// and a successful match is reused briefly while the same CDP connection stays open.
	// A replaced browser process closes that connection, which already disposes the transport; the
	// saved session tuple is still reread on every call, and every new connection re-inspects.
	private inspecting?: { key: string; promise: Promise<boolean> };
	private verifiedProcess?: { key: string; at: number };
	private readonly processReuseMs: number;
	constructor(processes: ProcessAdapter = createProcessAdapter(), stateReader: () => BrowserSessionState | undefined = loadBrowserState, processReuseMs = PROCESS_VERIFICATION_REUSE_MS) { this.processes = processes; this.stateReader = stateReader; this.processReuseMs = processReuseMs; }

	/** Check saved session identity and current OS tuple before every executor operation. Never recover implicitly. */
	async revalidateSession(expected: BrowserSessionState, signal?: AbortSignal): Promise<void> {
		if (signal?.aborted) throw new BrowserControlError("cancelled", "Browser operation was cancelled.");
		if (sameSessionTuple(expected, this.stateReader())) {
			const key = processKey(expected);
			// The fresh cached match has no intervening await. Only asynchronous inspection
			// needs a second registry read to detect a replacement during the query.
			if (this.verifiedProcess?.key === key && Date.now() - this.verifiedProcess.at < this.processReuseMs) return;
			if (await this.processVerified(expected, key) && sameSessionTuple(expected, this.stateReader())) {
				if (signal?.aborted) throw new BrowserControlError("cancelled", "Browser operation was cancelled.");
				return;
			}
		}
		this.disposeTransport();
		throw new BrowserControlError("session_stale", "Browser process/session identity changed. Use a normal verified attach to reconnect.");
	}

	private async processVerified(expected: BrowserSessionState, key: string, inspector = this.inspector ?? this.processes): Promise<boolean> {
		if (this.inspecting?.key !== key) {
			const generation = this.transportGeneration;
			const promise = inspector.inspect(expected.pid).then((observed) => processMatches(expected, observed), () => false);
			const inspecting = { key, promise };
			this.inspecting = inspecting;
			void promise.then((matched) => {
				if (this.inspecting === inspecting) this.inspecting = undefined;
				if (matched && generation === this.transportGeneration) this.verifiedProcess = { key, at: Date.now() };
			});
		}
		return await this.inspecting!.promise;
	}

	/** The owning extension creates once, retains this instance, and disposes on session invalidation/reload. */
	async connectTransport(state: BrowserSessionState, options: Omit<BrowserCdpOptions, "revalidate">): Promise<BrowserCdpTransport> {
		const launched = this.launchedInspector;
		const reuse = launched && sameSessionTuple(state, launched.state);
		if (reuse) this.launchedInspector = undefined;
		this.disposeTransport();
		const generation = this.transportGeneration;
		const snapshot = { ...state };
		const inspector = this.inspector = reuse ? launched.inspector : this.processes.openInspector?.();
		const releaseInspector = () => {
			if (this.inspector === inspector) this.inspector = undefined;
			inspector?.dispose();
		};
		try {
			const transport = await BrowserCdpTransport.connect(snapshot, { ...options, revalidate: (signal) => this.revalidateSession(snapshot, signal) });
			if (generation !== this.transportGeneration) { transport.dispose(); throw new BrowserControlError("cancelled", "Browser transport was invalidated while connecting."); }
			if (transport.signal.aborted) releaseInspector();
			else transport.signal.addEventListener("abort", releaseInspector, { once: true });
			this.transport = transport;
			return transport;
		} catch (error) { releaseInspector(); throw error; }
	}

	/** Resource shutdown only. In particular, attached operator browsers and every tab are preserved. */
	disposeTransport(): void {
		this.transportGeneration++;
		this.verifiedProcess = undefined;
		this.inspecting = undefined;
		this.transport?.dispose();
		this.transport = undefined;
		this.inspector?.dispose();
		this.inspector = undefined;
		this.launchedInspector?.inspector.dispose();
		this.launchedInspector = undefined;
	}

	async status(_signal?: AbortSignal): Promise<BrowserCommandResult> {
		const state = loadBrowserState();
		if (!state) return { code: 0, stdout: "status: no owned session state", stderr: "" };
		const online = await cdpOnline(state.cdpPort);
		const launched = this.launchedInspector;
		const inspector = launched && sameSessionTuple(state, launched.state) ? launched.inspector
			: this.transport && !this.transport.signal.aborted && sameSessionTuple(state, this.transport.state) ? this.inspector : undefined;
		const verified = online && (inspector
			? await this.processVerified(state, processKey(state), inspector)
			: processMatches(state, await this.processes.inspect(state.pid)))
			&& sameSessionTuple(state, loadBrowserState());
		return { code: 0, stdout: `status: ${state.sessionMode === "attached" ? "attached session" : "owned session"} record found\nsessionMode: ${state.sessionMode ?? "owned"}\nprofileMode: ${state.profileMode}\ncdpOnline: ${online}\nprocessTupleVerified: ${verified}`, stderr: "" };
	}

	async attach(input: { profileAlias: string; extensionMode: ExtensionMode; cdpPort?: number; url?: string; signal?: AbortSignal; timeoutMs?: number }): Promise<BrowserCommandResult> {
		const statePath = getBrowserStatePath();
		const old = loadBrowserState();
		if (old && processMatches(old, await this.processes.inspect(old.pid))) throw new BrowserControlError("session_occupied", "An owned or attached browser session is already connected.");
		this.disposeTransport();
		if (old) await fs.promises.rm(statePath, { force: true });
		const configured = readBrowserConfig().profiles[input.profileAlias];
		if (!configured) throw new BrowserControlError("profile_unknown", `Unknown profile alias ${input.profileAlias}. Run browser_session discover and /browser-setup.`);
		const profile = resolveConfiguredProfile(input.profileAlias, undefined, discoverBraveProfiles(configured.userDataDir ? [configured.userDataDir] : undefined));
		const port = validateCdpPort(input.cdpPort ?? DEFAULT_CDP_PORT);
		const executable = findBrave();
		if (!executable) throw new BrowserControlError("brave_missing", "Brave executable not found; the attached process cannot be verified.");
		await waitForCdp(port, () => {}, input.signal, "attach_failed", input.timeoutMs);
		const expectedRoot = path.resolve(profile.userDataDir);
		const candidates = (await this.processes.list()).filter((item) =>
			canonical(item.executablePath) === canonical(executable)
			&& canonical(item.userDataDir ?? "") === canonical(expectedRoot)
			&& item.profileDirectory === profile.profileDirectory
			&& item.remoteDebuggingAddress === "127.0.0.1"
			&& Number(item.port) === port,
		);
		const ids = new Set(candidates.map((item) => item.pid));
		const roots = candidates.filter((item) => !ids.has(item.parentPid));
		if (roots.length !== 1) throw new BrowserControlError("attach_unverified", "The localhost CDP process does not expose one Brave root with the configured user-data-dir, profile, and port flags.");
		const root = roots[0]!;
		let state: BrowserSessionState = { version: 1, sessionId: randomUUID().replaceAll("-", ""), sessionMode: "attached", profileMode: "real", profileAlias: input.profileAlias, cdpPort: port, pid: root.pid, processStartTime: root.creationTime, executablePath: path.resolve(root.executablePath), userDataDir: expectedRoot, profileDirectory: profile.profileDirectory, extensionMode: input.extensionMode, extensionsExpected: configured.extensionsExpected ?? false, comparisonGeneration: 0 };
		await saveBrowserState(state);
		try {
			if (input.url) {
				const response = await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(input.url)}`, { method: "PUT", signal: input.signal });
				if (!response.ok) throw new BrowserControlError("target_missing", "CDP could not open the requested URL on the attached browser.");
				const target = await response.json() as { id?: string };
				state = { ...state, targetId: target.id };
				await saveBrowserState(state);
			}
			const extensionTargets = (await listAllTargets(port)).filter((target) => target.url.startsWith("chrome-extension://"));
			if ((input.extensionMode === "disabled" && extensionTargets.length) || (input.extensionMode === "enabled" && state.extensionsExpected && !extensionTargets.length)) throw new BrowserControlError("extension_mode_mismatch", "Attached browser extension mode and observable runtime targets disagree.");
		} catch (error) {
			await fs.promises.rm(statePath, { force: true });
			throw error;
		}
		return { code: 0, stdout: `attached: ${state.sessionId}`, stderr: "" };
	}

	async start(input: { profileMode: ProfileMode; profileAlias?: string; extensionMode: ExtensionMode; allowLocalhostTlsErrors?: boolean; downloadDirectory?: string; url?: string; signal?: AbortSignal; timeoutMs?: number }): Promise<BrowserCommandResult> {
		if (input.downloadDirectory !== undefined && input.profileMode !== "isolated") throw new BrowserControlError("download_scope", "A download directory can only be configured for an owned isolated session.");
		const statePath = getBrowserStatePath();
		const old = loadBrowserState();
		if (old && processMatches(old, await this.processes.inspect(old.pid))) throw new BrowserControlError("session_occupied", "An owned browser session is already running.");
		this.disposeTransport();
		if (old) await fs.promises.rm(statePath, { force: true });
		const executable = findBrave();
		if (!executable) throw new BrowserControlError("brave_missing", "Brave executable not found. Install Brave or set BRAVE_PATH.");
		const marker = randomUUID().replaceAll("-", "");
		let userDataDir: string, profileDirectory: string, extensionsExpected = false;
		let downloadDirectory: string | undefined;
		if (input.profileMode === "real") {
			if (!input.profileAlias) throw new BrowserControlError("profile_required", "Real profile start requires a configured alias.");
			const configured = readBrowserConfig().profiles[input.profileAlias];
			const profile = resolveConfiguredProfile(input.profileAlias, undefined, discoverBraveProfiles(configured?.userDataDir ? [configured.userDataDir] : undefined));
			userDataDir = profile.userDataDir; profileDirectory = profile.profileDirectory; extensionsExpected = configured?.extensionsExpected ?? false;
		} else {
			userDataDir = path.join(getAgentDir(), "browser", input.downloadDirectory === undefined ? "pi-profile" : `pi-download-${marker}`); profileDirectory = "Pi";
			await fs.promises.mkdir(userDataDir, { recursive: true });
			if (input.downloadDirectory !== undefined) {
				// A normal native preference in the disposable profile preserves
				// Brave's filename collision, warning and download policies.
				await fs.promises.mkdir(input.downloadDirectory, { recursive: true });
				downloadDirectory = await fs.promises.realpath(input.downloadDirectory);
				const preferences = path.join(userDataDir, profileDirectory, "Preferences");
				await fs.promises.mkdir(path.dirname(preferences), { recursive: true });
				await fs.promises.writeFile(preferences, JSON.stringify({ download: { default_directory: downloadDirectory, prompt_for_download: false } }), { flag: "wx" });
			}
		}
		if (input.allowLocalhostTlsErrors && input.profileMode !== "isolated") throw new BrowserControlError("tls_exception_scope", "The localhost TLS exception is available only for Pi-owned isolated sessions.");
		const port = await freePort();
		const args = browserLaunchArgs({ cdpPort: port, userDataDir, profileDirectory, marker, extensionMode: input.extensionMode, allowLocalhostTlsErrors: input.allowLocalhostTlsErrors });
		const display = linuxDisplay();
		const child = spawn(executable, args, { detached: false, stdio: ["ignore", "pipe", "pipe"], windowsHide: true, ...(display ? { env: { ...process.env, DISPLAY: display } } : {}) });
		let stdoutBytes = 0, stderrBytes = 0, spawnError: string | undefined, lastProbe: CdpProbeResult = { status: "unreachable" };
		child.stdout?.on("data", (chunk: Buffer) => { stdoutBytes += chunk.length; });
		child.stderr?.on("data", (chunk: Buffer) => { stderrBytes += chunk.length; });
		child.on("error", (error) => { spawnError = error.name; });
		const launchGeneration = this.transportGeneration;
		const inspector = this.processes.openInspector?.();
		const list = () => inspector?.list?.() ?? this.processes.list();
		let keepInspector = false;
		try {
			try {
				await waitForCdp(port, (probe) => { lastProbe = probe; }, input.signal, "launch_failed", input.timeoutMs);
			} catch (error) {
				const observedAtFailure = await list();
				const markerMatches = observedAtFailure.filter((item) => item.marker === marker && item.port === String(port));
				const childState = child.exitCode !== null ? `exited(${child.exitCode})` : child.signalCode ? `signaled(${child.signalCode})` : "running";
				const diagnostics = [
					`endpoint=${lastProbe.status}`,
					...(lastProbe.httpStatus === undefined ? [] : [`httpStatus=${lastProbe.httpStatus}`]),
					...(lastProbe.product ? [`product=${lastProbe.product}`] : []),
					...(lastProbe.protocolVersion ? [`protocolVersion=${lastProbe.protocolVersion}`] : []),
					`child=${childState}`,
					`markerProcesses=${markerMatches.length}`,
					`stdoutBytes=${stdoutBytes}`,
					`stderrBytes=${stderrBytes}`,
					...(spawnError ? [`spawnError=${spawnError}`] : []),
				].join(", ");
				try { child.kill(); } catch {}
				if (error instanceof BrowserControlError) throw new BrowserControlError(error.code, `${error.message} Diagnostics: ${diagnostics}.`);
				throw error;
			}
			const observed = await list();
			const matches = observed.filter((item) => item.marker === marker && item.port === String(port) && canonical(item.userDataDir ?? "") === canonical(userDataDir) && item.profileDirectory === profileDirectory);
			const ids = new Set(matches.map((item) => item.pid));
			const root = matches.filter((item) => !ids.has(item.parentPid)).sort((a, b) => String(a.creationTime).localeCompare(String(b.creationTime)))[0];
			if (!root || canonical(root.executablePath) !== canonical(executable)) { try { child.kill(); } catch {} throw new BrowserControlError("ownership_unverified", "Surviving Brave root process could not be verified."); }
			let state: BrowserSessionState = { version: 1, sessionId: randomUUID().replaceAll("-", ""), sessionMode: "owned", launchMarker: marker, profileMode: input.profileMode, ...(input.profileAlias ? { profileAlias: input.profileAlias } : {}), cdpPort: port, pid: root.pid, processStartTime: root.creationTime, executablePath: path.resolve(root.executablePath), userDataDir: path.resolve(userDataDir), profileDirectory, extensionMode: input.extensionMode, allowLocalhostTlsErrors: input.allowLocalhostTlsErrors ?? false, ...(downloadDirectory ? { downloadDirectory } : {}), extensionsExpected, comparisonGeneration: 0 };
			await saveBrowserState(state);
			if (input.url) {
				const response = await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(input.url)}`, { method: "PUT", signal: input.signal });
				if (!response.ok) { await this.stop(); throw new BrowserControlError("target_missing", "CDP could not open the requested URL; owned launch was cleaned up."); }
				const target = await response.json() as { id?: string }; state = { ...state, targetId: target.id }; await saveBrowserState(state);
			}
			const extensionTargets = (await listAllTargets(port)).filter((target) => target.url.startsWith("chrome-extension://"));
			if ((input.extensionMode === "disabled" && extensionTargets.length) || (input.extensionMode === "enabled" && extensionsExpected && !extensionTargets.length)) { await this.stop(); throw new BrowserControlError("extension_mode_mismatch", "Extension mode and observable runtime targets disagree; owned launch was cleaned up."); }
			if (inspector && launchGeneration === this.transportGeneration) {
				this.launchedInspector?.inspector.dispose();
				this.launchedInspector = { state, inspector };
				keepInspector = true;
			}
			return { code: 0, stdout: `started: ${state.sessionId}`, stderr: "" };
		} finally { if (!keepInspector) inspector?.dispose(); }
	}

	async stop(_signal?: AbortSignal): Promise<BrowserCommandResult> {
		this.disposeTransport();
		const state = loadBrowserState();
		if (!state) return { code: 0, stdout: "close-owned: already_absent", stderr: "" };
		if (state.sessionMode === "attached") { await fs.promises.rm(getBrowserStatePath(), { force: true }); return { code: 0, stdout: "close-attached: preserved", stderr: "" }; }
		if (!processMatches(state, await this.processes.inspect(state.pid))) { await fs.promises.rm(getBrowserStatePath(), { force: true }); return { code: 0, stdout: "close-owned: detached", stderr: "" }; }
		try { await this.processes.terminate(state.pid); } catch (error) { return { code: 1, stdout: "close-owned: failed", stderr: String(error) }; }
		for (let attempt = 0; attempt < 20; attempt++) {
			let alive: boolean;
			try { alive = this.processes.isRunning?.(state.pid) ?? Boolean(await this.processes.inspect(state.pid)); }
			catch (error) { return { code: 1, stdout: "close-owned: failed", stderr: String(error) }; }
			if (!alive) {
				await fs.promises.rm(getBrowserStatePath(), { force: true });
				if (state.profileMode === "isolated" && state.downloadDirectory && /^[a-f0-9]{32}$/.test(state.launchMarker ?? "")
					&& path.resolve(state.userDataDir) === path.join(getAgentDir(), "browser", `pi-download-${state.launchMarker}`)) {
					try { await fs.promises.rm(state.userDataDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 }); }
					catch { return { code: 0, stdout: "close-owned: stopped\nDisposable download profile cleanup incomplete.", stderr: "" }; }
				}
				return { code: 0, stdout: "close-owned: stopped", stderr: "" };
			}
			await new Promise((resolve) => setTimeout(resolve, 100));
		}
		return { code: 1, stdout: "close-owned: incomplete", stderr: "Process remained after termination." };
	}
}
