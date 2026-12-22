import { expect, it, vi } from "vitest";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import profileCommands from "../extensions/commands.ts";

// Completion registration uses the real command registry without running Git.
function completions() {
	const registered = new Map<string, Parameters<ExtensionAPI["registerCommand"]>[1]>();
	profileCommands({
		registerEntryRenderer: vi.fn(),
		registerTool: vi.fn(),
		registerCommand: (name: string, options: Parameters<ExtensionAPI["registerCommand"]>[1]) => registered.set(name, options),
		registerShortcut: vi.fn(),
		on: vi.fn(),
	} as unknown as ExtensionAPI);
	return registered.get("commit")!.getArgumentCompletions!;
}

it("suggests push for a partial argument and lets the completed command submit", () => {
	const complete = completions();
	expect(complete("pu")).toEqual([{ value: "push", label: "push" }]);
	expect(complete("push")).toBeNull();
});
