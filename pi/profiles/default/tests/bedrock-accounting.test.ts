import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getBuiltinModels } from "@earendil-works/pi-ai/providers/all";
import { appendRecord, createBaseline, formatStatus, formatUsage, makeRecord, readBaseline, readRecords, summarize } from "../lib/bedrock/ledger.ts";
import { parseCaller, parseResults, queryArgs } from "../lib/bedrock/cloudwatch-snapshot.ts";
import { estimateUsage, PRICING_BASIS } from "../lib/bedrock/pricing.ts";
import { accountBedrockMessage } from "../lib/bedrock/accounting.ts";
import { VERSION } from "@earendil-works/pi-coding-agent";

const opus55Target = "anthropic.claude-opus-5-5";
function exactCatalogRates(target: string) {
	const model = getBuiltinModels("amazon-bedrock").find(entry => entry.id === target);
	if (!model) throw new Error(`Expected installed Pi catalog entry for ${target}`);
	return model.cost;
}

const dirs: string[] = [];
afterEach(() => { vi.unstubAllEnvs(); for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });
function temp() { const dir = mkdtempSync(join(tmpdir(), "bedrock-ledger-")); dirs.push(dir); vi.stubEnv("PI_CODING_AGENT_DIR", dir); return dir; }

describe("Bedrock accounting", () => {
	it("accepts personal AWS caller identities for cross-sign-in reconciliation", () => {
		const ssoArn = "arn:aws:sts::058264305403:assumed-role/AWSReservedSSO_ccb-bedrock-developer_be76b6b5ed07216e/mike.glenn";
		expect(parseCaller(JSON.stringify({ Arn: ssoArn }))).toBe(ssoArn);
		expect(parseCaller(JSON.stringify({ Arn: "arn:aws:iam::058264305403:user/mike.glenn" }))).toBe("arn:aws:iam::058264305403:user/mike.glenn");
		expect(parseCaller(JSON.stringify({ Arn: "arn:aws:iam::058264305403:user/team/platform/mike.glenn" }))).toBe("arn:aws:iam::058264305403:user/team/platform/mike.glenn");
		expect(parseCaller(JSON.stringify({ Arn: "arn:aws:sts::058264305403:assumed-role/OtherRole/mike.glenn" }))).toContain("OtherRole");
		for (const Arn of ["not-an-arn", "arn:aws:iam::invalid:user/mike.glenn"]) {
			expect(() => parseCaller(JSON.stringify({ Arn }))).toThrow();
		}
	});
	it.each([
		"arn:aws:iam::058264305403:user/mike.glenn",
		"arn:aws:sts::058264305403:assumed-role/AWSReservedSSO_ccb-bedrock-developer_be76b6b5ed07216e/mike.glenn",
	])("aggregates only the same person across sign-ins using %s", principal => {
		const dashboard = JSON.stringify({ DashboardBody: JSON.stringify({ widgets: [{ properties: {
			title: "Estimated Bedrock Cost by User",
			query: "SOURCE '/aws/bedrock/ccb'\n| fields identity.arn as userArn\n| stats coalesce(sum(inputCost), 0) + coalesce(sum(outputCost), 0) + coalesce(sum(cacheWriteCost), 0) + coalesce(sum(cacheReadCost), 0) as estimatedCost, count() as invocations by userArn\n| sort estimatedCost desc\n| limit 50",
		} }] }) });
		const args = queryArgs(dashboard, principal, new Date("2026-10-27T12:00:00Z"), "bedrock");
		const query = args[args.indexOf("--query-string") + 1];
		expect(query).not.toContain("by userArn");
		expect(query).toContain("filter userArn like");
		const pattern = query.split("filter userArn like /")[1].split("/ | stats")[0];
		const matcher = new RegExp(pattern);
		for (const arn of [
			"arn:aws:iam::058264305403:user/mike.glenn",
			"arn:aws:iam::058264305403:user/team/platform/mike.glenn",
			"arn:aws:sts::058264305403:assumed-role/AWSReservedSSO_ccb-bedrock-developer_be76b6b5ed07216e/mike.glenn",
			"arn:aws:sts::058264305403:assumed-role/OtherRole/mike.glenn",
		]) expect(matcher.test(arn)).toBe(true);
		for (const arn of [
			"arn:aws:iam::058264305403:user/alex.bays",
			"arn:aws:iam::058264305403:user/BedrockAPIKey-7lh9",
			"arn:aws:sts::058264305403:assumed-role/OtherRole/alex.bays",
			"arn:aws:iam::058264305403:user/mikeXglenn",
			"arn:aws:iam::058264305403:user/mike.glenn.extra",
			"arn:aws:iam::999999999999:user/mike.glenn",
		]) expect(matcher.test(arn)).toBe(false);
		expect(query).not.toContain("SOURCE");
		expect(query).toContain("as estimatedCost, count() as invocations | sort");
		expect(args).toContain("/aws/bedrock/ccb");
		expect(args[args.indexOf("--start-time") + 1]).toBe(String(Date.parse("2026-10-01T00:00:00Z") / 1000));
	});
	it("rejects sign-in-grouped results rather than saving only one sign-in's cost", () => {
		const principal = "arn:aws:iam::058264305403:user/mike.glenn";
		const row = [{ field: "userArn", value: principal }, { field: "estimatedCost", value: "1" }, { field: "invocations", value: "2" }];
		expect(() => parseResults(JSON.stringify({ status: "Complete", results: [row] }), principal, "2026-10-27T12:00:00Z")).toThrow("grouped by sign-in identity");
		expect(() => parseResults(JSON.stringify({ status: "Complete", results: [row, row] }), principal, "2026-10-27T12:00:00Z")).toThrow("not a personal total");
	});
	it("keeps unknown targets unpriced", () => {
		expect(estimateUsage("openai.gpt-5.6-luna", { input: 1_000_000 }).total).toBeCloseTo(0.22);
		expect(estimateUsage("unknown", { input: 10 }).status).toBe("unpriced");
	});
	it.each([
		["anthropic.claude-opus-5", "global.anthropic.claude-opus-5", [5, 25, 0.5, 6.25]],
		["anthropic.claude-haiku-4-5", "global.anthropic.claude-haiku-4-5-20251001-v1:0", [1, 5, 0.1, 1.25]],
		["eu.anthropic.claude-opus-5", "eu.anthropic.claude-opus-5", [5.5, 27.5, 0.55, 6.875]],
		["us.xai.grok-4.7", "us.xai.grok-4.7", [2.2, 6.6, 0.55, 0]],
	] as const)("prices %s using its explicit catalog target", (target, catalogTarget, rates) => {
		const price = estimateUsage(target, { input: 1_000_000, output: 1_000_000, cacheRead: 1_000_000, cacheWrite: 1_000_000 });
		expect(price.status).toBe("estimated");
		expect(price.catalogTarget).toBe(catalogTarget);
		expect(price.components).toEqual({ input: rates[0], output: rates[1], cacheRead: rates[2], cacheWrite: rates[3] });
		expect(price.total).toBeCloseTo(rates.reduce<number>((sum, rate) => sum + rate, 0));
	});
	it.each([
		[opus55Target, undefined, 1, 0],
		[opus55Target, 400_000, 0.6, 0.4],
		[opus55Target, 1_000_000, 0, 1],
		["us.anthropic.claude-opus-5-5", 400_000, 0.6, 0.4],
	] as const)("prices reported cache writes for %s (%s one-hour tokens)", (target, cacheWrite1h, shortMillions, longMillions) => {
		vi.stubEnv("PI_CACHE_RETENTION", "long");
		const rates = exactCatalogRates(target);
		const expected = shortMillions * rates.cacheWrite + longMillions * 2 * rates.input;
		const price = estimateUsage(target, { cacheWrite: 1_000_000, cacheWrite1h });
		expect(price.catalogTarget).toBe(target);
		expect(price.components?.cacheWrite).toBeCloseTo(expected);
		expect(price.total).toBeCloseTo(expected);
		expect(price.basis).toBe(PRICING_BASIS);
		expect(price.basis).toContain(`pi-${VERSION}-catalog`);
	});
	it("preserves reported one-hour writes through accounting, persistence and reporting", async () => {
		temp();
		const rates = exactCatalogRates(opus55Target);
		const expected = 0.6 * rates.cacheWrite + 0.4 * 2 * rates.input;
		const result = await accountBedrockMessage({
			role: "assistant", provider: "bedrock-mantle", api: "anthropic-messages",
			model: opus55Target, responseModel: opus55Target,
			timestamp: Date.now(), usage: { cacheWrite: 1_000_000, cacheWrite1h: 400_000 },
		}, "cache-session");
		expect(result?.persisted).toBe(true);
		expect(result?.message.usage.cost.cacheWrite).toBeCloseTo(expected);
		const [record] = await readRecords();
		expect(record.usage.cacheWrite1h).toBe(400_000);
		expect(record.usage.cacheWrite).toBe(1_000_000);
		const summary = await summarize(record.month);
		expect(summary.cost).toBeCloseTo(expected);
		expect(formatUsage(summary)).toContain(`$${expected.toFixed(2)}`);
	});
	it.each([
		["amazon-bedrock", "bedrock-converse-stream", "us.anthropic.claude-opus-5-5", "runtime"],
		["bedrock-mantle", "bedrock-converse-stream", "us.anthropic.claude-opus-5-5", "runtime"],
		["amazon-bedrock", "bedrock-converse-stream", "us.xai.grok-4.7", "runtime"],
		["bedrock-mantle", "anthropic-messages", "anthropic.claude-opus-5-5", "mantle-anthropic"],
		["bedrock-mantle", "openai-responses", "openai.gpt-5.6-luna", "mantle-openai"],
	])("labels %s %s accounting by its transport", async (provider, api, target, transport) => {
		temp();
		vi.stubEnv("BEDROCK_MANTLE_REGION", "us-west-2");
		const result = await accountBedrockMessage({ role: "assistant", provider, api, model: target, responseModel: target, usage: { input: 10 } });
		expect(result?.record.transport).toBe(transport);
		expect(result?.record.region).toBe(transport === "runtime" ? undefined : "us-west-2");
	});
	it("does not infer unknown releases, regional aliases, or missing targets", () => {
		for (const target of ["anthropic.claude-opus-99", "eu.anthropic.claude-haiku-4-5", undefined]) {
			expect(estimateUsage(target, { input: 100 }).status).toBe("unpriced");
		}
	});
	it("recovers old unpriced observations without altering the ledger or existing estimates", async () => {
		const dir = temp();
		const input = { timestamp: Date.parse("2026-09-11T12:00:00Z"), provider: "bedrock-mantle", model: "anthropic.claude-opus-5", usage: { input: 1_000_000 } };
		const oldPricing = { status: "unpriced", basis: "old-catalog", reason: "no exact catalog price" } as const;
		const recovered = { ...makeRecord({ ...input, target: input.model, session: "recovered" }), pricing: oldPricing };
		const missingTarget = { ...makeRecord({ ...input, session: "missing-target" }), pricing: oldPricing };
		const unknown = { ...makeRecord({ ...input, target: "unknown", session: "unknown" }), pricing: oldPricing };
		const preserved = makeRecord({ ...input, target: input.model, session: "preserved" });
		preserved.pricing = { status: "estimated", basis: "recorded-price", total: 7 };
		for (const record of [recovered, missingTarget, unknown, preserved]) await appendRecord(record);
		const file = join(dir, "bedrock-usage.jsonl"); const original = readFileSync(file, "utf8");
		const summary = await summarize(recovered.month);
		expect(summary.cost).toBe(12);
		expect(summary.unpriced).toBe(2);
		expect(summary.records.find(record => record.id === recovered.id)?.pricing.catalogTarget).toBe("global.anthropic.claude-opus-5");
		expect(summary.records.find(record => record.id === preserved.id)?.pricing).toEqual(preserved.pricing);
		expect(await summarize(recovered.month)).toEqual(summary);
		expect(readFileSync(file, "utf8")).toBe(original);
		expect((await readRecords())[0].pricing).toEqual(oldPricing);
	});
	it("deduplicates records and preserves observation-time estimates", async () => {
		temp(); const record = makeRecord({ timestamp: 1000, session: "s", provider: "amazon-bedrock", model: "openai.gpt-5.6-luna", usage: { input: 100 } });
		expect(await appendRecord(record)).toBe(true); expect(await appendRecord(record)).toBe(false);
		expect(await readRecords()).toEqual([record]); expect((await summarize(record.month)).cost).toBe(record.pricing.total);
	});
	it("serializes concurrent writers, skips malformed lines, and labels baseline/unpriced coverage", async () => {
		const dir = temp(); const now = Date.now(); const records = [1, 2, 3].map(offset => makeRecord({ timestamp: now + offset, session: `s${offset}`, provider: "bedrock-mantle", model: "logical", target: "unknown", usage: { output: 2 } }));
		await Promise.all(records.map(record => appendRecord(record)));
		writeFileSync(join(dir, "operator-footer-usage.json"), JSON.stringify({ [records[0].month]: 1.25 }));
		const summary = await summarize(records[0].month); expect(summary.records).toHaveLength(3); expect(summary.unpriced).toBe(3); expect(summary.baseline).toBe(1.25); expect(formatStatus(summary)).toContain("unpriced");
	});
	it("uses a cross-sign-in personal CloudWatch snapshot and counts only later local records", async () => {
		temp(); const capturedAt = new Date(); const before = makeRecord({ timestamp: capturedAt.getTime() - 1, provider: "amazon-bedrock", model: "openai.gpt-5.6-luna", usage: { input: 100 } }); const after = makeRecord({ timestamp: capturedAt.getTime() + 1, provider: "amazon-bedrock", model: "openai.gpt-5.6-luna", usage: { input: 200 } }); await appendRecord(before); await appendRecord(after);
		const principal = parseCaller(JSON.stringify({ Arn: "arn:aws:iam::058264305403:user/mike.glenn" }));
		const row = [[{ field: "estimatedCost", value: "2.50" }, { field: "invocations", value: "4" }]];
		const baseline = parseResults(JSON.stringify({ status: "Complete", results: row }), principal, capturedAt.toISOString()).baseline!; expect(await createBaseline(baseline)).toBe(true);
		expect(baseline).toMatchObject({ scope: "user", accountId: "058264305403", userName: "mike.glenn", invocations: 4 });
		const summary = await summarize(baseline.month); expect(summary.baseline).toBe(2.5); expect(summary.records.map(record => record.id)).toEqual([after.id]);
		expect(formatUsage(summary)).toBe("Bedrock:        $2.50 this month\n  AWS reported: $2.50\n  Cache-read:    0.0%");
	});
	it("shows a weighted local cache-read rate without raw cache counts", () => {
		const records = [
			makeRecord({ provider: "amazon-bedrock", model: "anthropic.claude-opus-5", usage: { input: 100, output: 1000, cacheRead: 800, cacheWrite: 100 } }),
			makeRecord({ provider: "amazon-bedrock", model: "anthropic.claude-haiku-4-5", usage: { input: 1000, output: 1000 } }),
		];
		const report = formatUsage({ month: records[0].month, records, cost: 1, baseline: 0, unpriced: 0 });
		expect(report).toMatch(/^Bedrock: +\$1\.00 this month\n/);
		expect(report.endsWith("  Cache-read: 40.0%")).toBe(true);
		expect(report).not.toContain("Total:");
		expect(report).toContain("Tokens:  100 in, 1.0K out");
		expect(report).not.toContain("cache read");
		expect(report).not.toContain("cache write");
		expect(formatUsage({ month: records[0].month, records: [], cost: 0, baseline: 1, unpriced: 0 })).not.toContain("Cache-read");
		const incomplete = formatUsage({ month: records[0].month, records: [], cost: 0, baseline: 1, unpriced: 2 });
		expect(incomplete).toContain("$1.00 known spend");
		expect(incomplete).toContain("Incomplete: cost unavailable for 2 requests");
		const consolidated = formatUsage({ month: records[0].month, records: [], cost: 0, baseline: 1, unpriced: 0 }, 2.25);
		expect(consolidated).toMatch(/^Bedrock:\s+\$3\.25/m);
		expect(consolidated).toMatch(/^  Claude:\s+\$2\.25/m);
	});
	it("aligns model names, costs, and token columns across different widths", () => {
		const records = [
			makeRecord({ provider: "amazon-bedrock", model: "opus-5", usage: { input: 8, output: 4500 } }),
			makeRecord({ provider: "amazon-bedrock", model: "fable-5-1", usage: { input: 14, output: 10200 } }),
		];
		records[0].pricing = { status: "estimated", basis: "test", total: 0.17 };
		records[1].pricing = { status: "estimated", basis: "test", total: 12.67 };
		const report = formatUsage({ month: records[0].month, records, cost: 12.84, baseline: 0, unpriced: 0 });
		const decimalColumns = report.split("\n").map(line => line.indexOf(".")).filter(column => column >= 0);
		expect(new Set(decimalColumns).size).toBe(1);
		expect(report.split("\n").slice(1, 3)).toEqual([
			"  opus-5:     $0.17 Tokens:  8 in,  4.5K out",
			"  fable-5-1: $12.67 Tokens: 14 in, 10.2K out",
		]);
	});
	it("publishes exactly one competing baseline and never alters existing state", async () => {
		const dir = temp(); const file = join(dir, "baseline.json");
		const first = { schemaVersion: 1, month: "2026-09", principal: "first", amount: 1, invocations: 1, capturedAt: "2026-09-01T00:00:00.000Z", source: "cloudwatch-bedrock-invocation-logs" } as const;
		const second = { ...first, month: "2026-10", principal: "second", amount: 2 };
		const results = await Promise.all([createBaseline(first, file), createBaseline(second, file)]);
		expect(results.sort()).toEqual([false, true]);
		const published = readFileSync(file, "utf8"); expect([first.principal, second.principal]).toContain((await readBaseline(file))?.principal);
		expect(await createBaseline(first, file)).toBe(false); expect(readFileSync(file, "utf8")).toBe(published);
		writeFileSync(file, "malformed"); expect(await createBaseline(second, file)).toBe(false); expect(readFileSync(file, "utf8")).toBe("malformed");
		expect(readdirSync(dir).filter(name => name.endsWith(".tmp"))).toEqual([]);
	});
	it("validates before publication without leaving blocking state", async () => {
		const dir = temp(); const file = join(dir, "baseline.json");
		await expect(createBaseline({ schemaVersion: 1 } as any, file)).rejects.toThrow("Invalid Bedrock cost baseline");
		expect(readdirSync(dir)).toEqual([]);
	});
});
