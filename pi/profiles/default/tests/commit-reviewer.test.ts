import { expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appendGitignoreRule, buildCommitTask, describeCommitTool, formatPublicationEligibility, validateGitignorePattern } from "../commands/commit/reviewer.ts";

it("isolates the review inventory to the current repository", () => {
	const inventory = ['Repository: .\n M "first.txt"', 'Repository: child\n?? "new.txt"'];
	const root = "C:/work/repo with spaces";
	const task = buildCommitTask(false, root, inventory);
	expect(task).toContain(`Repository root: ${JSON.stringify(root)}`);
	expect(task).toContain(inventory[0]);
	expect(task).toContain("Repository: child");
	expect(task).not.toContain('?? "new.txt"');

	const childTask = buildCommitTask(false, root, inventory, "child");
	expect(childTask).toContain(`Repository root: ${JSON.stringify(join(root, "child"))}`);
	expect(childTask).toContain(inventory[1]);
	expect(childTask).not.toContain(' M "first.txt"');
});

it("omits publication in commit-only runs and identifies detached HEAD as ineligible", () => {
	expect(formatPublicationEligibility(false, "main")).toBe("");
	expect(formatPublicationEligibility(true, "topic")).toContain('"topic"');
	expect(formatPublicationEligibility(true, "")).toContain("detached HEAD");
});

it("validates and appends one ignore rule without duplicates", async () => {
	const repo = mkdtempSync(join(tmpdir(), "commit-ignore-"));
	try {
		await appendGitignoreRule(repo, "cache/");
		await appendGitignoreRule(repo, "cache/");
		expect(readFileSync(join(repo, ".gitignore"), "utf8")).toBe("cache/\n");
		expect(() => validateGitignorePattern("!cache/")).toThrow(/Negated/);
		expect(() => validateGitignorePattern("C:\\temp")).toThrow(/Absolute/);
		expect(() => validateGitignorePattern("**/*")).toThrow(/Blanket/);
		const aborted = AbortSignal.abort();
		await expect(appendGitignoreRule(repo, "other/", aborted)).rejects.toThrow();
	} finally { rmSync(repo, { recursive: true, force: true }); }
});

it("retains complete failure commands, including the tail and original whitespace", () => {
	expect(describeCommitTool("read", { path: "AGENTS.md" })).toBe("file read: AGENTS.md");
	expect(describeCommitTool("ask_ignore", { repo: "modules/child", candidate: "root-only.txt" })).toBe("ignore decision: root-only.txt (repository modules/child)");
	const command = `pwd && git diff -- '${"x".repeat(400)}'\n&& git check-ignore 'file with  spaces.lock'`;
	for (const name of ["bash", "inspect"]) expect(describeCommitTool(name, { command })).toBe(`shell command: ${command}`);
});
