import { randomUUID } from "node:crypto";
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const DAY = 86_400_000;
const safeId = (id: string) => /^[\w./:~+-]{1,160}$/.test(id) ? id : "unknown";
const date = (at: number) => new Date(at).toISOString().slice(0, 10);

type Call = { id: string; at: number; provider: string; model: string; purpose: string; kind: "start" };
type Event = Call | { id: string; at: number; kind: "http"; status: number; retryAt?: number }
	| { id: string; at: number; kind: "finish"; outcome: string; latencyMs: number };

function retryAt(value: string | undefined, at: number): number | undefined {
	if (!value || value.length > 64) return;
	const parsed = /^\d+$/.test(value) ? at + Number(value) * 1000 : Date.parse(value);
	if (Number.isFinite(parsed) && parsed >= at) return parsed;
}

export default function (pi: ExtensionAPI) {
	const directory = join(process.env.LOCALAPPDATA || process.env.XDG_STATE_HOME || join(homedir(), ".local", "state"), "pi", "model-calls");
	const path = (at: number) => join(directory, `${date(at)}.jsonl`);
	let active: Call | undefined;
	let writeFailed = false;
	function append(event: Event) {
		try {
			mkdirSync(directory, { recursive: true, mode: 0o700 });
			appendFileSync(path(event.at), `${JSON.stringify(event)}\n`, { mode: 0o600 });
		} catch {
			writeFailed = true;
		}
	}

	pi.on("before_provider_request", (_event, ctx) => {
		if (!ctx.model) return;
		active = { id: randomUUID(), at: Date.now(), kind: "start", provider: safeId(ctx.model.provider),
			model: safeId(ctx.model.id), purpose: process.env.PI_MODEL_CALL_PURPOSE === "manual_eval"
				? "manual_eval" : ctx.hasUI ? "interactive" : "noninteractive" };
		append(active);
	});
	pi.on("after_provider_response", (event) => {
		if (!active || !Number.isInteger(event.status) || event.status < 100 || event.status > 599) return;
		const at = Date.now();
		append({ id: active.id, at, kind: "http", status: event.status,
			retryAt: event.status === 429 ? retryAt(event.headers["retry-after"], at) : undefined });
	});
	pi.on("message_end", (event) => {
		if (!active || event.message.role !== "assistant") return;
		const at = Date.now();
		const reason = event.message.stopReason;
		const outcome = reason === "error" && /\b429\b|rate.limit|free usage limit/i.test(event.message.errorMessage ?? "")
			? "rate_limited" : ["stop", "length", "toolUse", "error", "aborted"].includes(reason) ? reason : "unknown";
		append({ id: active.id, at, kind: "finish", outcome, latencyMs: at - active.at });
		active = undefined;
	});

	pi.registerCommand("model-calls", {
		description: "Show this machine's last 24 hours of Pi model calls and rate limits",
		handler: async (_args, ctx) => {
			const now = Date.now();
			const starts = new Map<string, Call>();
			const finishes = new Map<string, string>();
			const limited = new Map<string, { count: number; retryAt: number }>();
			for (const day of [now - DAY, now]) {
				let lines: string[];
				try { lines = readFileSync(path(day), "utf8").split("\n"); }
				catch (error) {
					if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
						ctx.ui.notify("Cannot read the local model call ledger.", "error");
						return;
					}
					continue;
				}
				for (const line of lines) {
					if (!line) continue;
					let row: Event;
					try { row = JSON.parse(line); } catch { continue; }
					if (row.at < now - DAY) continue;
					if (row.kind === "start") starts.set(row.id, row);
					else if (row.kind === "finish") finishes.set(row.id, row.outcome);
					else if (row.kind === "http" && row.status === 429) {
						const prior = limited.get(row.id);
						limited.set(row.id, { count: (prior?.count ?? 0) + 1, retryAt: Math.max(prior?.retryAt ?? 0, row.retryAt ?? 0) });
					}
				}
			}
			const totals = new Map<string, { attempts: number; outcomes: Record<string, number>; limits: number; retryAt: number }>();
			for (const row of starts.values()) {
				const route = `${row.provider}/${row.model} (${row.purpose})`;
				const total = totals.get(route) ?? { attempts: 0, outcomes: {}, limits: 0, retryAt: 0 };
				const outcome = finishes.get(row.id) ?? "unfinished";
				total.attempts++;
				total.outcomes[outcome] = (total.outcomes[outcome] ?? 0) + 1;
				const http = limited.get(row.id);
				total.limits += http?.count ?? 0;
				total.retryAt = Math.max(total.retryAt, http?.retryAt ?? 0);
				totals.set(route, total);
			}
			const lines = [...totals].sort(([a], [b]) => a.localeCompare(b)).map(([route, total]) =>
				`${route}: ${total.attempts} attempts, ${Object.entries(total.outcomes).map(([outcome, n]) => `${n} ${outcome}`).join(", ")}, ${total.limits} HTTP 429s${total.retryAt ? `, reported retry ${new Date(total.retryAt).toISOString()}` : ""}`);
			ctx.ui.notify(["Pi model calls (24h, local machine)", ...lines,
				...(!lines.length ? ["No calls recorded."] : []), ...(writeFailed ? ["Some entries could not be written."] : [])].join("\n"), writeFailed ? "warning" : "info");
		},
	});
}
